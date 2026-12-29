import {
  MAX_REPROGRAMACIONES_POR_TURNO,
  type MotivoRestriccionAutogestion,
  type TurnoAutogestionItem,
} from '../../../shared/schemas/turnosAutogestion';
import { esEstadoSuscripcionBloqueado } from '../middlewares/tenantStatusGuard';
import type { TurnoAutogestionRow } from '../repositories/turnosAutogestionRepository';
import type { EstadoSuscripcion } from '../types';
import { obtenerFechaHoraCordoba } from '../utils/timezone';

export class TokenInvalidoOExpiradoError extends Error {
  readonly codigo = 'TOKEN_INVALIDO_O_EXPIRADO' as const;
  readonly status: 404 | 410;

  constructor(status: 404 | 410 = 404) {
    super(
      status === 404
        ? 'El enlace de tu turno no es válido o ya no está vigente.'
        : 'Este enlace expiró: el turno ya fue cancelado, reprogramado o finalizado.',
    );
    this.name = 'TokenInvalidoOExpiradoError';
    this.status = status;
  }
}

export class AutogestionRestriccionError extends Error {
  readonly codigo: MotivoRestriccionAutogestion;

  constructor(codigo: MotivoRestriccionAutogestion, mensaje: string) {
    super(mensaje);
    this.name = 'AutogestionRestriccionError';
    this.codigo = codigo;
  }
}

export class NegocioNoActivoError extends Error {
  readonly codigo: 'SITIO_SUSPENDIDO' | 'REPROGRAMACION_NO_DISPONIBLE';

  constructor(codigo: 'SITIO_SUSPENDIDO' | 'REPROGRAMACION_NO_DISPONIBLE') {
    super(
      codigo === 'SITIO_SUSPENDIDO'
        ? 'Sitio temporalmente suspendido'
        : 'La reprogramación online no está disponible en este momento. Podés cancelar tu turno o comunicarte con el local.',
    );
    this.name = 'NegocioNoActivoError';
    this.codigo = codigo;
  }
}

export function construirMensajeRestriccion(
  motivo: MotivoRestriccionAutogestion,
  margenHoras: number,
): string {
  switch (motivo) {
    case 'MARGEN_CANCELACION_VENCIDO':
      return `Solo podés modificar tu turno hasta ${margenHoras} h antes del horario reservado. Comunicate con el local para consultarlo.`;
    case 'TURNO_YA_INICIADO':
      return 'Tu turno ya comenzó o finalizó, por lo que no se puede modificar online.';
    case 'MAX_REPROGRAMACIONES_ALCANZADO':
      return `Alcanzaste el máximo de ${MAX_REPROGRAMACIONES_POR_TURNO} reprogramaciones para este turno. Podés cancelarlo o comunicarte con el local.`;
    case 'NEGOCIO_PAUSADO':
      return 'La reprogramación online no está disponible en este momento. Podés cancelar tu turno o comunicarte con el local.';
  }
}

export interface EvaluacionAutogestion {
  negocio_pausado: boolean;
  puede_cancelar: boolean;
  puede_reprogramar: boolean;
  motivo_restriccion_cancelacion: MotivoRestriccionAutogestion | null;
  motivo_restriccion_reprogramacion: MotivoRestriccionAutogestion | null;
  reprogramaciones_restantes: number;
}

/**
 * Regla pura de autogestión (instantes UTC, equivalentes a America/Argentina/Cordoba):
 * - Cancelar: turno futuro y con al menos `margen_cancelacion_horas` de anticipación (permitido con negocio pausado).
 * - Reprogramar: lo anterior + negocio activo + no superar `MAX_REPROGRAMACIONES_POR_TURNO`.
 */
export function evaluarAutogestionTurno(params: {
  fechaHoraInicioIso: string;
  cantidadReprogramaciones: number;
  margenCancelacionHoras: number;
  estadoNegocio: EstadoSuscripcion;
  ahora: Date;
}): EvaluacionAutogestion {
  const msHastaInicio =
    new Date(params.fechaHoraInicioIso).getTime() - params.ahora.getTime();
  const margenMs = Math.max(0, params.margenCancelacionHoras) * 3_600_000;

  const motivoTiempo: MotivoRestriccionAutogestion | null =
    msHastaInicio <= 0
      ? 'TURNO_YA_INICIADO'
      : msHastaInicio < margenMs
        ? 'MARGEN_CANCELACION_VENCIDO'
        : null;

  const negocioPausado = esEstadoSuscripcionBloqueado(params.estadoNegocio);
  const restantes = Math.max(
    0,
    MAX_REPROGRAMACIONES_POR_TURNO - params.cantidadReprogramaciones,
  );

  const motivoReprogramar: MotivoRestriccionAutogestion | null = negocioPausado
    ? 'NEGOCIO_PAUSADO'
    : (motivoTiempo ??
      (restantes === 0 ? 'MAX_REPROGRAMACIONES_ALCANZADO' : null));

  return {
    negocio_pausado: negocioPausado,
    puede_cancelar: motivoTiempo === null,
    puede_reprogramar: motivoReprogramar === null,
    motivo_restriccion_cancelacion: motivoTiempo,
    motivo_restriccion_reprogramacion: motivoReprogramar,
    reprogramaciones_restantes: restantes,
  };
}

/** `404` si no existe; `410` si existe pero ya no es gestionable (cancelado, completado, token invalidado o finalizado). */
export function exigirTurnoVigente(
  row: TurnoAutogestionRow | null,
  ahora: Date,
): TurnoAutogestionRow {
  if (!row) {
    throw new TokenInvalidoOExpiradoError(404);
  }
  if (
    row.estado !== 'confirmado' ||
    row.token_invalidado_el !== null ||
    new Date(row.fecha_hora_fin).getTime() <= ahora.getTime()
  ) {
    throw new TokenInvalidoOExpiradoError(410);
  }
  return row;
}

export function mapearTurnoAutogestionItem(
  row: TurnoAutogestionRow,
): TurnoAutogestionItem {
  const inicio = obtenerFechaHoraCordoba(row.fecha_hora_inicio);
  const fin = obtenerFechaHoraCordoba(row.fecha_hora_fin);

  return {
    fecha: inicio.fecha,
    hora_inicio: inicio.hora,
    hora_fin: fin.hora,
    fecha_hora_inicio: row.fecha_hora_inicio,
    fecha_hora_fin: row.fecha_hora_fin,
    estado: 'confirmado',
    precio_historico: row.precio_historico,
    duracion_minutos_historica: row.duracion_minutos_historica,
    cantidad_reprogramaciones: row.cantidad_reprogramaciones,
    peluquero: row.peluquero,
    servicio: row.servicio,
    cliente: row.cliente
      ? { nombre: row.cliente.nombre, apellido: row.cliente.apellido }
      : null,
  };
}
