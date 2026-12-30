import { z } from 'zod';
import { fechaCalendarioIsoSchema } from './excepciones';

const MES_CALENDARIO_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const mesCalendarioIsoSchema = z
  .string()
  .trim()
  .regex(
    MES_CALENDARIO_REGEX,
    'El parámetro mes debe tener formato YYYY-MM válido (ej. 2026-12).',
  );

const fechaOpcionalQuerySchema = z.preprocess(
  (val) =>
    typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined,
  fechaCalendarioIsoSchema.optional(),
);

const mesOpcionalQuerySchema = z.preprocess(
  (val) =>
    typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined,
  mesCalendarioIsoSchema.optional(),
);

export const consultarEstadisticasAdminQuerySchema = z.object({
  fecha: fechaOpcionalQuerySchema,
  mes: mesOpcionalQuerySchema,
});

export type ConsultarEstadisticasAdminQuery = z.infer<
  typeof consultarEstadisticasAdminQuerySchema
>;

export interface MetricasCajaPeriodo {
  total_recaudado: number;
  cantidad_completados: number;
  cantidad_reservas_completadas: number;
  cantidad_pasadas_completadas: number;
  cantidad_ausentes: number;
  cantidad_cancelados_cliente: number;
  cantidad_cancelados_peluquero: number;
}

export interface PeluqueroEstadisticaResumen {
  id: string;
  nombre: string;
  apellido: string;
  activo: boolean;
}

export interface EstadisticasPorPeluqueroItem {
  peluquero: PeluqueroEstadisticaResumen;
  dia: MetricasCajaPeriodo;
  mes: MetricasCajaPeriodo;
}

export interface EstadisticasAdminData {
  alcance: 'negocio' | 'personal';
  fecha_dia: string;
  mes_periodo: string;
  mes_fecha_desde: string;
  mes_fecha_hasta: string;
  hoy_cordoba: string;
  mes_actual_cordoba: string;
  ahora_iso: string;
  dia: MetricasCajaPeriodo;
  mes: MetricasCajaPeriodo;
  /** Desglose por profesional visible únicamente para `admin` (`[]` en rol `peluquero`). */
  por_peluquero: EstadisticasPorPeluqueroItem[];
}
