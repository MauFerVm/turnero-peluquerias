import { z } from 'zod';

export const rolUsuarioSchema = z.enum(['super_admin', 'admin', 'peluquero']);
export type RolUsuario = z.infer<typeof rolUsuarioSchema>;

export const loginRequestSchema = z.object({
  correo: z
    .string({ required_error: 'El correo es obligatorio.' })
    .trim()
    .toLowerCase()
    .email('Ingresá un correo electrónico válido.')
    .max(150, 'El correo no puede superar los 150 caracteres.'),
  contrasena: z
    .string({ required_error: 'La contraseña es obligatoria.' })
    .min(1, 'Ingresá tu contraseña.')
    .max(128, 'La contraseña no puede superar los 128 caracteres.'),
  turnstileToken: z
    .string({ required_error: 'Completá la verificación anti-bots.' })
    .trim()
    .min(1, 'Completá la verificación anti-bots.'),
});

export type LoginRequestInput = z.infer<typeof loginRequestSchema>;

export interface UsuarioAutenticadoPublico {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: Exclude<RolUsuario, 'super_admin'>;
  es_peluquero: boolean;
}
