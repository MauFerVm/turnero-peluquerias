import { z } from 'zod';

export const servicioIdParamSchema = z.object({
  id: z.string().uuid('El identificador del servicio no es un UUID válido.'),
});

const nombreServicioSchema = z
  .string({ required_error: 'El nombre del servicio es obligatorio.' })
  .trim()
  .min(1, 'El nombre del servicio es obligatorio.')
  .max(100, 'El nombre no puede superar los 100 caracteres.');

const duracionMinutosSchema = z
  .number({
    required_error: 'La duración en minutos es obligatoria.',
    invalid_type_error: 'La duración debe ser un número entero.',
  })
  .int('La duración debe ser un número entero.')
  .min(15, 'La duración mínima es de 15 minutos.')
  .max(720, 'La duración máxima permitida es de 720 minutos.')
  .multipleOf(
    15,
    'La duración debe ser múltiplo de 15 minutos (ej. 15, 30, 45, 60).',
  );

const precioActualSchema = z
  .number({
    required_error: 'El precio es obligatorio.',
    invalid_type_error: 'El precio debe ser un número válido.',
  })
  .finite('El precio debe ser un número válido.')
  .min(0, 'El precio no puede ser negativo.')
  .max(99_999_999.99, 'El precio supera el límite máximo permitido.')
  .transform((val) => Math.round(val * 100) / 100);

const descripcionCrearSchema = z
  .union([
    z
      .string()
      .trim()
      .max(255, 'La descripción no puede superar los 255 caracteres.'),
    z.null(),
  ])
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null));

const descripcionPatchSchema = z
  .union([
    z
      .string()
      .trim()
      .max(255, 'La descripción no puede superar los 255 caracteres.'),
    z.null(),
  ])
  .optional()
  .transform((val) => {
    if (val === undefined) {
      return undefined;
    }
    return val && val.length > 0 ? val : null;
  });

export const crearServicioSchema = z.object({
  nombre: nombreServicioSchema,
  descripcion: descripcionCrearSchema,
  duracion_minutos: duracionMinutosSchema,
  precio_actual: precioActualSchema,
  activo: z
    .boolean({ invalid_type_error: 'El estado activo debe ser booleano.' })
    .optional()
    .default(true),
});

export const actualizarServicioSchema = z
  .object({
    nombre: nombreServicioSchema.optional(),
    descripcion: descripcionPatchSchema,
    duracion_minutos: duracionMinutosSchema.optional(),
    precio_actual: precioActualSchema.optional(),
    activo: z
      .boolean({ invalid_type_error: 'El estado activo debe ser booleano.' })
      .optional(),
  })
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.descripcion !== undefined ||
      data.duracion_minutos !== undefined ||
      data.precio_actual !== undefined ||
      data.activo !== undefined,
    {
      message: 'Debés enviar al menos un campo para actualizar.',
    },
  );

export type CrearServicioInput = z.infer<typeof crearServicioSchema>;
export type ActualizarServicioInput = z.infer<typeof actualizarServicioSchema>;

export interface ServicioItem {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  precio_actual: number;
  activo: boolean;
  creado_el: string;
  actualizado_el: string;
}
