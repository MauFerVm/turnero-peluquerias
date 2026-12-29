import { z } from 'zod';
import { fechaCalendarioIsoSchema } from './excepciones';
import { horaMinutoSchema, type PeluqueroActivoResumen } from './horarios';
import { peluqueroReservaOpcionalSchema } from './turnosPublicos';

/**
 * Tope de reprogramaciones por turno (`turnos.cantidad_reprogramaciones`).
 * NOTA: `PLAN_PROYECTO.md` no define un valor numérico; se centraliza acá para ajustarlo en un único lugar.
 */
export const MAX_REPROGRAMACIONES_POR_TURNO = 2;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const tokenAutogestionParamSchema = z.object({
  token: z
    .string({ required_error: 'El enlace de autogestión no es válido.' })
    .trim()
    .regex(UUID_V4_REGEX, 'El enlace de autogestión no es válido.'),
});

export const reprogramarTurnoPublicoSchema = z.object({
  fecha: fechaCalendarioIsoSchema,
  hora_inicio: horaMinutoSchema,
  /** `null` / `''` / `'cualquiera'` => asignación automática con `asignarPeluqueroOptimo`. */
  peluquero_id: peluqueroReservaOpcionalSchema,
  /** PLAN_PROYECTO.md (7.2) no exige Turnstile: el token UUID v4 es la credencial. Se acepta e ignora si llega. */
  turnstileToken: z.string().trim().min(1).optional(),
});

export type ReprogramarTurnoPublicoInput = z.infer<
  typeof reprogramarTurnoPublicoSchema
>;

export type MotivoRestriccionAutogestion =
  | 'MARGEN_CANCELACION_VENCIDO'
  | 'TURNO_YA_INICIADO'
  | 'MAX_REPROGRAMACIONES_ALCANZADO'
  | 'NEGOCIO_PAUSADO';

export type CodigoErrorAutogestion =
  | 'TOKEN_INVALIDO_O_EXPIRADO'
  | 'SITIO_SUSPENDIDO'
  | 'REPROGRAMACION_NO_DISPONIBLE'
  | 'HORARIO_NO_DISPONIBLE'
  | MotivoRestriccionAutogestion;

/** Detalle del turno visible para quien posee el enlace (sin IDs internos del turno ni del cliente). */
export interface TurnoAutogestionItem {
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado: 'confirmado';
  precio_historico: number;
  duracion_minutos_historica: number;
  cantidad_reprogramaciones: number;
  peluquero: PeluqueroActivoResumen;
  servicio: { id: string; nombre: string };
  cliente: { nombre: string; apellido: string } | null;
}

export interface TurnoAutogestionData {
  turno: TurnoAutogestionItem;
  negocio: {
    nombre_comercial: string;
    direccion: string | null;
    whatsapp: string | null;
    url_google_maps: string | null;
  };
  negocio_pausado: boolean;
  margen_cancelacion_horas: number;
  max_reprogramaciones: number;
  reprogramaciones_restantes: number;
  puede_cancelar: boolean;
  puede_reprogramar: boolean;
  motivo_restriccion_cancelacion: MotivoRestriccionAutogestion | null;
  motivo_restriccion_reprogramacion: MotivoRestriccionAutogestion | null;
}

export interface CancelacionTurnoAutogestionData {
  estado: 'cancelado_por_cliente';
  cancelado_el: string;
  mensaje: string;
}

export interface ReprogramacionTurnoAutogestionData {
  turno: TurnoAutogestionItem;
  /** Nuevo token rotado: el anterior deja de responder inmediatamente. */
  token_autogestion: string;
  ruta_autogestion: string;
  correo_enviado: boolean;
}
