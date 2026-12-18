import { z } from 'zod';

export const profileUpdateSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (val) => val === '' || (val.length >= 3 && val.length <= 30),
      'El usuario debe tener entre 3 y 30 caracteres.',
    )
    .refine(
      (val) => val === '' || /^[a-z0-9_]+$/.test(val),
      'Usa solo letras minúsculas, números y guion bajo (_).',
    )
    .transform((val) => (val === '' ? null : val)),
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

export type ProfileFormInput = z.input<typeof profileUpdateSchema>;
export type ProfileFormPayload = z.output<typeof profileUpdateSchema>;
