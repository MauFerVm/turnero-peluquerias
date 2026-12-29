export const ESTADOS_TURNO = [
  'confirmado',
  'completado',
  'ausente',
  'cancelado_por_cliente',
  'cancelado_por_peluquero',
] as const;

export type EstadoTurno = (typeof ESTADOS_TURNO)[number];

/**
 * Helper puro de asistencia asumida (reutilizable en Agenda 8.1 y Estadísticas/Caja 8.3):
 * - Sin mutar la base de datos, devuelve `'completado'` únicamente cuando el estado
 *   persistido del turno es `'confirmado'` y su `fecha_hora_fin <= ahora`.
 * - Los estados `'completado'`, `'ausente'`, `'cancelado_por_cliente'` y
 *   `'cancelado_por_peluquero'` conservan siempre su valor original.
 */
export function resolverEstadoEfectivoTurno(
  turno: {
    estado: EstadoTurno;
    fecha_hora_fin: string | Date;
  },
  ahora: Date = new Date(),
): EstadoTurno {
  if (turno.estado !== 'confirmado') {
    return turno.estado;
  }

  const finMs =
    turno.fecha_hora_fin instanceof Date
      ? turno.fecha_hora_fin.getTime()
      : Date.parse(turno.fecha_hora_fin);

  if (Number.isFinite(finMs) && finMs <= ahora.getTime()) {
    return 'completado';
  }

  return 'confirmado';
}
