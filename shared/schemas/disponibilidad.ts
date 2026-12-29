import { z } from 'zod';
import { fechaCalendarioIsoSchema } from './excepciones';
import type { DiaSemana, PeluqueroActivoResumen } from './horarios';

const peluqueroFiltroQuerySchema = z.preprocess(
  (val) => {
    if (typeof val !== 'string') return undefined;
    const limpio = val.trim();
    if (limpio === '' || limpio.toLowerCase() === 'cualquiera') {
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

const excluirTokenQuerySchema = z.preprocess(
  (val) =>
    typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined,
  z
    .string()
    .uuid('El token a excluir no es un UUID válido.')
    .optional()
    .transform((val) => val ?? null),
);

export const consultarDisponibilidadPublicaQuerySchema = z.object({
  fecha: fechaCalendarioIsoSchema,
  servicio_id: z
    .string({ required_error: 'El identificador del servicio es obligatorio.' })
    .trim()
    .uuid('El identificador del servicio no es un UUID válido.'),
  peluquero_id: peluqueroFiltroQuerySchema,
  /**
   * Token de autogestión del turno propio a ignorar en el cálculo (reprogramación el mismo día).
   * Nunca expone IDs internos: el backend resuelve el turno por `token_autogestion + negocio_id`.
   */
  excluir_token: excluirTokenQuerySchema,
});

export type ConsultarDisponibilidadPublicaQuery = z.infer<
  typeof consultarDisponibilidadPublicaQuerySchema
>;

export interface SlotPublicoDisponible {
  hora_inicio: string;
  hora_fin: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  es_adyacente: boolean;
  peluqueros_disponibles_ids: string[];
  peluquero_recomendado_id: string | null;
}

export type MotivoSinDisponibilidad =
  | 'DIA_HABITUAL_CERRADO'
  | 'LOCAL_CERRADO_EXCEPCION'
  | 'PELUQUERO_NO_ATIENDE_EXCEPCION'
  | 'PELUQUERO_DIA_HABITUAL_CERRADO'
  | 'SIN_CUPOS';

export interface DisponibilidadPublicaData {
  fecha: string;
  dia_semana: DiaSemana;
  servicio: {
    id: string;
    nombre: string;
    duracion_minutos: number;
    precio_actual: number;
  };
  duracion_minima_local_minutos: number;
  peluquero_filtro_id: string | null;
  peluqueros_habilitados: PeluqueroActivoResumen[];
  slots: SlotPublicoDisponible[];
  motivo_sin_disponibilidad: MotivoSinDisponibilidad | null;
}
