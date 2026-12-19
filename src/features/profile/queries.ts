import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AppRole, ProfileRow } from '../../lib/database.types';
import { getSupabaseClient } from '../../lib/supabase';
import { PROFILE_SELECT_COLUMNS } from '../auth/AuthProvider';
import type { ProfileUpdateInput } from './schemas';

export function useUpdateProfileMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<ProfileRow, Error, ProfileUpdateInput>({
    mutationFn: async (payload) => {
      if (!userId) {
        throw new Error('Debes iniciar sesión para editar tu perfil.');
      }
      const client = getSupabaseClient();
      // Only update CLS-allowed editable columns: username, full_name, bio, city
      const { data, error } = await client
        .from('profiles')
        .update({
          username: payload.username,
          full_name: payload.full_name,
          bio: payload.bio,
          city: payload.city,
        })
        .eq('id', userId)
        .select(PROFILE_SELECT_COLUMNS)
        .single();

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

export function getRoleBadgeInfo(role: AppRole | null | undefined): {
  label: string;
  className: string;
} {
  switch (role) {
    case 'admin':
      return {
        label: 'Administrador',
        className: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
      };
    case 'moderator':
      return {
        label: 'Moderador',
        className: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      };
    case 'seller':
      return {
        label: 'Vendedor',
        className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      };
    default:
      return {
        label: 'Usuario',
        className: 'border-border-strong bg-surface-muted text-text-secondary',
      };
  }
}
