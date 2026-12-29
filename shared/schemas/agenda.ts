import { z } from 'zod';
import type { EstadoTurno } from '../estadoTurno';
import { fechaCalendarioIsoSchema } from './excepciones';
import type { PeluqueroActivoResumen } from './horarios';

export const VISTAS_AGENDA = ['dia', 'semana'] as const;
export type VistaAgenda = (typeof VISTAS_AGENDA)[number];

const peluqueroFiltroAgendaQuerySchema = z.preprocess(
  (val) => {
    if (typeof val !== 'string') return undefined;
    const limpio = val.trim();
    if (limpio === '' || limpio.toLowerCase() === 'todos') {
      return null;
    }
    return limpio;
  },
  z
    .string()
    .uuid('El identificador del profesional no es un UUID válido.')
    .nullable()
    .optional()
    .transform((val) => val ?? null),
);

const fechaOpcionalAgendaQuerySchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined),
  fechaCalendarioIsoSchema.optional(),
);

export const consultarAgendaAdminQuerySchema = z.object({
  vista: z
    .preprocess(
      (val) => (typeof val === 'string' && val.trim() !== '' ? val.trim().toLowerCase() : undefined),
      z.enum(VISTAS_AGENDA, {
        errorMap: () => ({
          message: 'El parámetro vista debe ser "dia" o "semana".',
        }),
      }).optional(),
    )
    .transform((val) => val ?? 'dia'),
  fecha: fechaOpcionalAgendaQuerySchema,
  peluquero_id: peluqueroFiltroAgendaQuerySchema,
});

export type ConsultarAgendaAdminQuery = z.infer<
  typeof consultarAgendaAdminQuerySchema
>;

export interface ClienteAgendaAdminItem {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  celular: string;
}

export interface TurnoAgendaAdminItem {
  id: string;
  fecha_cordoba: string;
  hora_inicio_cordoba: string;
  hora_fin_cordoba: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado_persistido: EstadoTurno;
  estado_efectivo: EstadoTurno;
  es_sin_reserva: boolean;
  precio_historico: number;
  duracion_minutos_historica: number;
  motivo_cancelacion: string | null;
  peluquero: PeluqueroActivoResumen;
  servicio: {
    id: string;
    nombre: string;
  };
  /** `null` cuando `es_sin_reserva = true` (cliente de pasada). */
  cliente: ClienteAgendaAdminItem | null;
  ausencias_previas: number;
  whatsapp_url: string | null;
}

export interface AgendaAdminData {
  vista: VistaAgenda;
  fecha_pivote: string;
  fecha_desde: string;
  fecha_hasta: string;
  hoy_cordoba: string;
  peluquero_filtro_id: string | null;
  peluqueros: PeluqueroActivoResumen[];
  turnos: TurnoAgendaAdminItem[];
}
