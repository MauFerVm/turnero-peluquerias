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
  (val) =>
    typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined,
  fechaCalendarioIsoSchema.optional(),
);

export const consultarAgendaAdminQuerySchema = z.object({
  vista: z
    .preprocess(
      (val) =>
        typeof val === 'string' && val.trim() !== ''
          ? val.trim().toLowerCase()
          : undefined,
      z
        .enum(VISTAS_AGENDA, {
          errorMap: () => ({
            message: 'El parámetro vista debe ser "dia" o "semana".',
          }),
        })
        .optional(),
    )
    .transform((val) => val ?? 'dia'),
  fecha: fechaOpcionalAgendaQuerySchema,
  peluquero_id: peluqueroFiltroAgendaQuerySchema,
});

export type ConsultarAgendaAdminQuery = z.infer<
  typeof consultarAgendaAdminQuerySchema
>;

export const agendaTurnoIdParamSchema = z.object({
  id: z.string().trim().uuid('El identificador del turno no es un UUID válido.'),
});

export const actualizarAusenciaTurnoSchema = z.object({
  /** `true` marca el turno como `'ausente'`; `false` revierte `'ausente'` a `'confirmado'`. */
  ausente: z.boolean().optional().default(true),
});

export type ActualizarAusenciaTurnoInput = z.infer<
  typeof actualizarAusenciaTurnoSchema
>;

export const cancelarTurnoAgendaSchema = z.object({
  motivo: z
    .string()
    .trim()
    .max(200, 'El motivo interno no puede superar los 200 caracteres.')
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export type CancelarTurnoAgendaInput = z.infer<typeof cancelarTurnoAgendaSchema>;

export const crearClientePasadaSchema = z.object({
  servicio_id: z
    .string({ required_error: 'Debés seleccionar un servicio.' })
    .trim()
    .uuid('El identificador del servicio no es un UUID válido.'),
  peluquero_id: z.preprocess(
    (val) =>
      typeof val === 'string' && val.trim() === '' ? null : (val ?? null),
    z
      .string()
      .trim()
      .uuid('El identificador del profesional no es un UUID válido.')
      .nullable(),
  ),
  /** Destraba las advertencias suaves (superposición y/o fuera de horario) tras confirmar en el modal. */
  confirmar_solapamiento: z.boolean().optional().default(false),
  confirmar_advertencias: z.boolean().optional().default(false),
});

export type CrearClientePasadaInput = z.infer<typeof crearClientePasadaSchema>;

export type TipoAdvertenciaPasada =
  | 'SOLAPAMIENTO_TURNO_CONFIRMADO'
  | 'SOLAPAMIENTO_PASADA_EN_CURSO'
  | 'FUERA_DE_HORARIO';

export interface AdvertenciaPasadaItem {
  tipo: TipoAdvertenciaPasada;
  mensaje: string;
}

export interface ConflictoSolapamientoPasadaResponse {
  ok: false;
  codigo: 'SOLAPAMIENTO_TURNO_PROXIMO' | 'ADVERTENCIA_CLIENTE_PASADA';
  requiere_confirmacion: true;
  advertencias: AdvertenciaPasadaItem[];
  proximo_turno_hora?: string;
  minutos_excedidos?: number;
  pasada_en_curso_hasta_hora?: string;
  fuera_de_horario?: boolean;
  error: string;
}

export interface ServicioPasadaAgendaItem {
  id: string;
  nombre: string;
  duracion_minutos: number;
  precio_actual: number;
  peluqueros_habilitados_ids: string[];
}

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
  ahora_iso: string;
  peluquero_filtro_id: string | null;
  peluqueros: PeluqueroActivoResumen[];
  peluqueros_activos: PeluqueroActivoResumen[];
  servicios_pasada: ServicioPasadaAgendaItem[];
  turnos: TurnoAgendaAdminItem[];
}
