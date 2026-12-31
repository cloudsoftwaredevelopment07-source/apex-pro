import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  AddDisputeEvidenceResult,
  DisputeEvidenceRow,
  DisputeRow,
  OpenOrderDisputeResult,
} from '../../lib/database.types';
import { isSafeUrl } from '../../lib/sanitize';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { compressProductImage } from '../publish/services/imagePipeline';

export interface DisputePartySummary {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
}

export interface DisputeWithParties extends DisputeRow {
  buyer: DisputePartySummary | null;
  seller: DisputePartySummary | null;
  opener: DisputePartySummary | null;
  resolver: DisputePartySummary | null;
}

export interface DisputeEvidenceWithSubmitter extends DisputeEvidenceRow {
  submitter: DisputePartySummary | null;
}

export const DISPUTE_EVIDENCE_BUCKET = 'dispute-evidence';
export const MAX_DISPUTE_EVIDENCE_BYTES = 5 * 1024 * 1024;
export const MAX_INITIAL_EVIDENCE_FILES = 4;

export const openDisputeSchema = z.object({
  orderId: z.string().uuid('Identificador de orden inválido.'),
  reason: z.enum([
    'not_received',
    'damaged',
    'not_as_described',
    'wrong_item',
    'other',
  ]),
  description: z
    .string()
    .trim()
    .min(10, 'Describe el problema con al menos 10 caracteres.')
    .max(2000, 'La descripción no puede superar 2000 caracteres.'),
});

export const addDisputeEvidenceSchema = z.object({
  disputeId: z.string().uuid('Identificador de disputa inválido.'),
  note: z
    .string()
    .trim()
    .max(1000, 'La nota no puede superar 1000 caracteres.'),
});

export const DISPUTE_PARTIES_SELECT = `
  id, order_id, opened_by, buyer_id, seller_id, reason, description,
  status, resolution, refund_minor, resolution_notes, resolved_by,
  sla_due_at, resolved_at, created_at, updated_at,
  buyer:profiles!disputes_buyer_id_fkey ( id, username, full_name, avatar_url ),
  seller:profiles!disputes_seller_id_fkey ( id, username, full_name, avatar_url ),
  opener:profiles!disputes_opened_by_fkey ( id, username, full_name ),
  resolver:profiles!disputes_resolved_by_fkey ( id, username, full_name )
`;

const DISPUTE_EVIDENCE_SELECT = `
  id, dispute_id, submitted_by, note, storage_path, created_at,
  submitter:profiles!dispute_evidence_submitted_by_fkey ( id, username, full_name, avatar_url )
`;

export async function uploadDisputeEvidenceImage(
  orderId: string,
  userId: string,
  file: File,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Cada evidencia debe ser una imagen válida.');
  }

  const compressed = await compressProductImage(file);
  if (compressed.fullBlob.size > MAX_DISPUTE_EVIDENCE_BYTES) {
    throw new Error('La imagen comprimida supera el límite de 5 MB.');
  }

  const contentType = compressed.fullExt === 'webp' ? 'image/webp' : 'image/jpeg';
  // RLS enforces foldername[1] = order_id AND foldername[2] = auth.uid()
  const storagePath = `${orderId}/${userId}/${crypto.randomUUID()}.${compressed.fullExt}`;
  const client = getSupabaseClient();

  const { error } = await client.storage
    .from(DISPUTE_EVIDENCE_BUCKET)
    .upload(storagePath, compressed.fullBlob, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }
  return storagePath;
}

export function useDisputeEvidenceSignedUrlQuery(
  storagePath: string | null,
  enabled: boolean,
) {
  return useQuery<string | null>({
    queryKey: ['dispute-evidence-signed-url', storagePath],
    enabled: Boolean(storagePath) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 4 * 60_000,
    queryFn: async () => {
      if (!storagePath) return null;
      const client = getSupabaseClient();
      const { data, error } = await client.storage
        .from(DISPUTE_EVIDENCE_BUCKET)
        .createSignedUrl(storagePath, 300);

      if (error) throw new Error(error.message);
      const url = data?.signedUrl ?? null;
      return isSafeUrl(url) ? url : null;
    },
  });
}

export function useMyDisputesByOrderQuery(userId: string | undefined) {
  return useQuery<Map<string, DisputeWithParties>>({
    queryKey: ['my-disputes', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      if (!userId) return new Map<string, DisputeWithParties>();
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('disputes')
        .select(DISPUTE_PARTIES_SELECT)
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      const map = new Map<string, DisputeWithParties>();
      for (const row of (data ?? []) as unknown as DisputeWithParties[]) {
        map.set(row.order_id, row);
      }
      return map;
    },
  });
}

export function useDisputeEvidenceQuery(
  disputeId: string | undefined,
  enabled: boolean,
) {
  return useQuery<DisputeEvidenceWithSubmitter[]>({
    queryKey: ['dispute-evidence', disputeId],
    enabled: Boolean(disputeId) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 10_000,
    queryFn: async () => {
      if (!disputeId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('dispute_evidence')
        .select(DISPUTE_EVIDENCE_SELECT)
        .eq('dispute_id', disputeId)
        .order('created_at', { ascending: true });

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as DisputeEvidenceWithSubmitter[];
    },
  });
}

export function useOpenDisputeMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    OpenOrderDisputeResult,
    Error,
    {
      orderId: string;
      reason: z.infer<typeof openDisputeSchema>['reason'];
      description: string;
      files: File[];
    }
  >({
    mutationFn: async ({ orderId, reason, description, files }) => {
      if (!userId) throw new Error('Debes iniciar sesión para abrir una disputa.');
      const parsed = openDisputeSchema.safeParse({ orderId, reason, description });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Revisa los datos de la disputa.');
      }

      if (files.length > MAX_INITIAL_EVIDENCE_FILES) {
        throw new Error(`Máximo ${MAX_INITIAL_EVIDENCE_FILES} fotos de evidencia inicial.`);
      }

      const uploadedPaths: string[] = [];
      for (const file of files) {
        const path = await uploadDisputeEvidenceImage(parsed.data.orderId, userId, file);
        uploadedPaths.push(path);
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('open_order_dispute_atomic', {
        p_order_id: parsed.data.orderId,
        p_reason: parsed.data.reason,
        p_description: parsed.data.description,
        p_evidence_paths: uploadedPaths,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se recibió confirmación al abrir la disputa.');
      return data as OpenOrderDisputeResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-disputes', userId] });
      void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-open-disputes-count'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
    },
  });
}

export function useAddDisputeEvidenceMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    AddDisputeEvidenceResult,
    Error,
    {
      disputeId: string;
      orderId: string;
      note: string;
      file: File | null;
    }
  >({
    mutationFn: async ({ disputeId, orderId, note, file }) => {
      if (!userId) throw new Error('Debes iniciar sesión para aportar evidencia.');
      const parsed = addDisputeEvidenceSchema.safeParse({ disputeId, note });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Nota inválida.');
      }

      if (!parsed.data.note && !file) {
        throw new Error('Escribe un descargo o adjunta una foto de evidencia.');
      }

      let storagePath: string | null = null;
      if (file) {
        storagePath = await uploadDisputeEvidenceImage(orderId, userId, file);
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('add_dispute_evidence_atomic', {
        p_dispute_id: parsed.data.disputeId,
        p_note: parsed.data.note,
        p_storage_path: storagePath,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo guardar la evidencia.');
      return data as AddDisputeEvidenceResult;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['dispute-evidence', vars.disputeId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
    },
  });
}
