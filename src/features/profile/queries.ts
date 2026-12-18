import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AppRole,
  EditableProfileInput,
  UserProfile,
  UserRoleRecord,
} from '../../lib/database.types';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';

const PROFILE_COLUMNS =
  'id, username, full_name, bio, city, avatar_url, is_verified, created_at, updated_at';

const ROLE_COLUMNS = 'user_id, role, assigned_at, updated_at';

export function useProfileQuery(userId: string | undefined) {
  return useQuery<UserProfile | null>({
    queryKey: ['profile', userId],
    enabled: Boolean(userId) && isSupabaseConfigured,
    queryFn: async () => {
      if (!userId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .maybeSingle<UserProfile>();

      if (error) {
        throw new Error(error.message);
      }
      return data;
    },
  });
}

export function useUserRoleQuery(userId: string | undefined) {
  return useQuery<UserRoleRecord | null>({
    queryKey: ['user-role', userId],
    enabled: Boolean(userId) && isSupabaseConfigured,
    queryFn: async () => {
      if (!userId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('user_roles')
        .select(ROLE_COLUMNS)
        .eq('user_id', userId)
        .maybeSingle<UserRoleRecord>();

      if (error) {
        throw new Error(error.message);
      }
      return data;
    },
  });
}

export function useUpdateProfileMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<UserProfile, Error, EditableProfileInput>({
    mutationFn: async (payload) => {
      if (!userId) {
        throw new Error('Debes iniciar sesión para editar tu perfil.');
      }
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('profiles')
        .update({
          username: payload.username,
          full_name: payload.full_name,
          bio: payload.bio,
          city: payload.city,
        })
        .eq('id', userId)
        .select(PROFILE_COLUMNS)
        .single<UserProfile>();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Ese nombre de usuario ya está en uso. Elige otro.');
        }
        throw new Error(error.message);
      }

      return data;
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(['profile', userId], updatedProfile);
    },
  });
}

export function getRoleDisplay(role: AppRole | undefined): {
  label: string;
  badgeClass: string;
} {
  switch (role) {
    case 'admin':
      return {
        label: 'Administrador',
        badgeClass: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
      };
    case 'moderator':
      return {
        label: 'Moderador',
        badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      };
    case 'seller':
      return {
        label: 'Vendedor',
        badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      };
    default:
      return {
        label: 'Usuario',
        badgeClass: 'border-border-strong bg-surface-muted text-text-secondary',
      };
  }
}
