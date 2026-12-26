import { z } from 'zod';

export const profileUpdateSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'El nombre de usuario debe tener entre 3 y 32 caracteres.')
    .max(32, 'El nombre de usuario debe tener entre 3 y 32 caracteres.')
    .regex(
      /^[a-z0-9_]+$/,
      'Usa solo letras minúsculas, números y guion bajo (_).',
    ),
  full_name: z
    .string()
    .trim()
    .max(100, 'El nombre completo no puede superar los 100 caracteres.'),
  bio: z
    .string()
    .trim()
    .max(500, 'La biografía no puede superar los 500 caracteres.'),
  city: z
    .string()
    .trim()
    .max(80, 'La ciudad no puede superar los 80 caracteres.'),
});

export type ProfileUpdateInput = z.output<typeof profileUpdateSchema>;
