import { z } from 'zod';

export const miembroIdParamSchema = z.object({
  id: z.string().uuid('El identificador del integrante no es un UUID válido.'),
});

const nombrePersonaSchema = z
  .string({ required_error: 'El nombre es obligatorio.' })
  .trim()
  .min(1, 'El nombre es obligatorio.')
  .max(80, 'El nombre no puede superar los 80 caracteres.');

const apellidoPersonaSchema = z
  .string({ required_error: 'El apellido es obligatorio.' })
  .trim()
  .min(1, 'El apellido es obligatorio.')
  .max(80, 'El apellido no puede superar los 80 caracteres.');

const correoMiembroSchema = z
  .string({ required_error: 'El correo electrónico es obligatorio.' })
  .trim()
  .toLowerCase()
  .email('Ingresá un correo electrónico válido.')
  .max(150, 'El correo no puede superar los 150 caracteres.');

const contrasenaAltaSchema = z
  .string({ required_error: 'La contraseña inicial es obligatoria.' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(128, 'La contraseña no puede superar los 128 caracteres.');

const contrasenaEdicionOpcionalSchema = z
  .string()
  .max(128, 'La contraseña no puede superar los 128 caracteres.')
  .optional()
  .transform((val) => (val === undefined || val === '' ? undefined : val))
  .refine((val) => val === undefined || val.length >= 8, {
    message: 'La nueva contraseña debe tener al menos 8 caracteres.',
  });

const servicioIdsArraySchema = z
  .array(
    z.string().uuid('Uno o más identificadores de servicio no son válidos.'),
  )
  .max(200, 'Se superó la cantidad máxima de servicios asignables.')
  .transform((ids) => Array.from(new Set(ids)));

export const crearPeluqueroSchema = z.object({
  nombre: nombrePersonaSchema,
  apellido: apellidoPersonaSchema,
  correo: correoMiembroSchema,
  contrasena: contrasenaAltaSchema,
  activo: z
    .boolean({ invalid_type_error: 'El estado activo debe ser booleano.' })
    .optional()
    .default(true),
  rol: z
    .unknown()
    .optional()
    .refine((val) => val === undefined || val === 'peluquero', {
      message:
        'No está permitido crear otro administrador: solo se pueden dar de alta usuarios con rol peluquero.',
    })
    .transform(() => 'peluquero' as const),
  servicio_ids: servicioIdsArraySchema.optional().default([]),
});

export const actualizarMiembroEquipoSchema = z
  .object({
    nombre: nombrePersonaSchema.optional(),
    apellido: apellidoPersonaSchema.optional(),
    correo: correoMiembroSchema.optional(),
    contrasena: contrasenaEdicionOpcionalSchema,
    activo: z
      .boolean({ invalid_type_error: 'El estado activo debe ser booleano.' })
      .optional(),
    es_peluquero: z
      .boolean({ invalid_type_error: 'es_peluquero debe ser booleano.' })
      .optional(),
    rol: z
      .unknown()
      .optional()
      .refine((val) => val === undefined, {
        message:
          'No está permitido modificar el rol de un usuario ni asignar otro administrador.',
      }),
  })
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.apellido !== undefined ||
      data.correo !== undefined ||
      data.contrasena !== undefined ||
      data.activo !== undefined ||
      data.es_peluquero !== undefined,
    {
      message: 'Debés enviar al menos un campo para actualizar.',
    },
  );

export const asignarServiciosMiembroSchema = z.object({
  servicio_ids: servicioIdsArraySchema,
});

export type CrearPeluqueroInput = z.infer<typeof crearPeluqueroSchema>;
export type ActualizarMiembroEquipoInput = z.infer<
  typeof actualizarMiembroEquipoSchema
>;
export type AsignarServiciosMiembroInput = z.infer<
  typeof asignarServiciosMiembroSchema
>;

export interface MiembroEquipoItem {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: 'admin' | 'peluquero';
  es_peluquero: boolean;
  activo: boolean;
  servicio_ids: string[];
  creado_el: string;
  actualizado_el: string;
}
