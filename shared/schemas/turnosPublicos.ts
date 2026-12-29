import { z } from 'zod';
import { fechaCalendarioIsoSchema } from './excepciones';
import { horaMinutoSchema, type PeluqueroActivoResumen } from './horarios';
import { normalizarCelularArgentina } from './negocio';

export const peluqueroReservaOpcionalSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val !== 'string') return val;
    const limpio = val.trim();
    if (limpio === '' || limpio.toLowerCase() === 'cualquiera') {
      return null;
    }
    return limpio;
  },
  z
    .string({
      invalid_type_error: 'El identificador del profesional no es válido.',
    })
    .uuid('El identificador del profesional no es un UUID válido.')
    .nullable(),
);

const nombrePersonaSchema = (etiqueta: string) =>
  z
    .string({ required_error: `${etiqueta} es obligatorio.` })
    .trim()
    .transform((val) => val.replace(/\s+/g, ' '))
    .refine((val) => val.length >= 2, {
      message: `${etiqueta} debe tener al menos 2 caracteres.`,
    })
    .refine((val) => val.length <= 80, {
      message: `${etiqueta} no puede superar los 80 caracteres.`,
    });

const correoClienteSchema = z
  .string({ required_error: 'El correo electrónico es obligatorio.' })
  .trim()
  .toLowerCase()
  .email('Ingresá un correo electrónico válido.')
  .max(150, 'El correo electrónico no puede superar los 150 caracteres.');

const celularClienteSchema = z
  .string({ required_error: 'El número de celular es obligatorio.' })
  .trim()
  .superRefine((val, ctx) => {
    if (!val) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'El número de celular es obligatorio.',
      });
      return;
    }
    if (!/^[0-9+\s().-]+$/.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'El celular solo puede contener dígitos y separadores habituales (+, espacios o guiones).',
      });
      return;
    }
    const normalizado = normalizarCelularArgentina(val);
    if (normalizado.length < 8 || normalizado.length > 15) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Ingresá un celular válido con código de área (ej. 3515550199).',
      });
    }
  })
  .transform((val) => normalizarCelularArgentina(val));

export const crearTurnoPublicoSchema = z.object({
  servicio_id: z
    .string({ required_error: 'Debés seleccionar un servicio.' })
    .trim()
    .uuid('El identificador del servicio no es un UUID válido.'),
  peluquero_id: peluqueroReservaOpcionalSchema,
  fecha: fechaCalendarioIsoSchema,
  hora_inicio: horaMinutoSchema,
  nombre: nombrePersonaSchema('El nombre'),
  apellido: nombrePersonaSchema('El apellido'),
  correo: correoClienteSchema,
  celular: celularClienteSchema,
  turnstileToken: z.string().trim().min(1).optional(),
});

export type CrearTurnoPublicoInput = z.infer<typeof crearTurnoPublicoSchema>;

export interface TurnoPublicoConfirmadoItem {
  id: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado: 'confirmado';
  precio_historico: number;
  duracion_minutos_historica: number;
  token_autogestion: string;
  ruta_autogestion: string;
  peluquero: PeluqueroActivoResumen;
  servicio: {
    id: string;
    nombre: string;
  };
  cliente: {
    id: string;
    nombre: string;
    apellido: string;
    correo: string;
    celular: string;
  };
  margen_cancelacion_horas: number;
}

export interface ReservaPublicaCreadaData {
  turno: TurnoPublicoConfirmadoItem;
  correo_enviado?: boolean;
}
