import { z } from 'zod';
import {
  horaAMinutos,
  horaMinutoSchema,
  type PeluqueroActivoResumen,
} from './horarios';

const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function esFechaCalendarioValida(valor: string): boolean {
  if (!FECHA_ISO_REGEX.test(valor)) {
    return false;
  }
  const [anioStr, mesStr, diaStr] = valor.split('-');
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }

  const verificacion = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    verificacion.getUTCFullYear() === anio &&
    verificacion.getUTCMonth() === mes - 1 &&
    verificacion.getUTCDate() === dia
  );
}

export const fechaCalendarioIsoSchema = z
  .string({ required_error: 'La fecha es obligatoria.' })
  .trim()
  .refine(esFechaCalendarioValida, {
    message: 'Ingresá una fecha calendario válida en formato YYYY-MM-DD.',
  });

const horaOpcionalNullableSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  horaMinutoSchema.nullable().optional().transform((val) => val ?? null),
);

const peluqueroIdOpcionalNullableSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .uuid('El identificador del profesional no es un UUID válido.')
    .nullable()
    .optional()
    .transform((val) => val ?? null),
);

export const excepcionIdParamSchema = z.object({
  id: z.string().uuid('El identificador de la excepción no es un UUID válido.'),
});

export const listarExcepcionesQuerySchema = z.object({
  peluquero_id: z
    .string()
    .trim()
    .refine((val) => val === 'global' || UUID_REGEX.test(val), {
      message: 'El filtro peluquero_id debe ser "global" o un UUID válido.',
    })
    .optional(),
  incluir_pasadas: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});

export const crearExcepcionAgendaSchema = z
  .object({
    peluquero_id: peluqueroIdOpcionalNullableSchema,
    fecha_inicio: fechaCalendarioIsoSchema,
    fecha_fin: fechaCalendarioIsoSchema,
    hora_inicio: horaOpcionalNullableSchema,
    hora_fin: horaOpcionalNullableSchema,
    motivo: z
      .string()
      .trim()
      .max(150, 'El motivo no puede superar los 150 caracteres.')
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    confirmar_cancelacion_turnos: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.fecha_fin < data.fecha_inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fecha_fin'],
        message:
          'La fecha de fin debe ser igual o posterior a la fecha de inicio.',
      });
    }

    const tieneInicio = data.hora_inicio !== null;
    const tieneFin = data.hora_fin !== null;

    if (tieneInicio !== tieneFin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [tieneInicio ? 'hora_fin' : 'hora_inicio'],
        message:
          'Para un recorte horario debés indicar tanto hora de inicio como hora de fin (o dejar ambas vacías para día completo).',
      });
      return;
    }

    if (
      data.hora_inicio !== null &&
      data.hora_fin !== null &&
      horaAMinutos(data.hora_fin) <= horaAMinutos(data.hora_inicio)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hora_fin'],
        message:
          'La hora de fin de la excepción debe ser posterior a la hora de inicio.',
      });
    }
  });

export type CrearExcepcionAgendaInput = z.infer<typeof crearExcepcionAgendaSchema>;
export type ListarExcepcionesQueryInput = z.infer<
  typeof listarExcepcionesQuerySchema
>;

export interface ExcepcionAgendaItem {
  id: string;
  peluquero_id: string | null;
  peluquero: PeluqueroActivoResumen | null;
  es_global: boolean;
  es_dia_completo: boolean;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string | null;
  hora_fin: string | null;
  motivo: string | null;
  creado_el: string;
}

export interface ExcepcionesAdminListData {
  excepciones: ExcepcionAgendaItem[];
  peluqueros_activos: PeluqueroActivoResumen[];
  hoy_cordoba: string;
}

export interface TurnoComprometidoCliente {
  id: string;
  nombre: string;
  apellido: string;
  celular: string;
  correo: string;
}

export interface TurnoComprometidoItem {
  id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  fecha_cordoba: string;
  hora_inicio_cordoba: string;
  hora_fin_cordoba: string;
  peluquero: PeluqueroActivoResumen;
  servicio: {
    id: string;
    nombre: string;
  };
  cliente: TurnoComprometidoCliente | null;
  whatsapp_url: string | null;
}

export interface ConflictoTurnosComprometidosResponse {
  ok: false;
  requiere_confirmacion: true;
  codigo: 'TURNOS_COMPROMETIDOS';
  error: string;
  cantidad_turnos_comprometidos: number;
  turnos_comprometidos: TurnoComprometidoItem[];
}

export interface CrearExcepcionResultadoData {
  excepcion: ExcepcionAgendaItem;
  turnos_cancelados_count: number;
  turnos_cancelados: TurnoComprometidoItem[];
}
