import type {
  ConsultarDisponibilidadPublicaQuery,
  DisponibilidadPublicaData,
  MotivoSinDisponibilidad,
} from '../../../shared/schemas/disponibilidad';
import { obtenerInsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import { buscarTurnoConfirmadoVigentePorToken } from '../repositories/turnosAutogestionRepository';
import type { EnvBindings } from '../types';
import { cordobaLocalAIsoUtc, sumarDiasCalendario } from '../utils/timezone';
import {
  calcularDisponibilidad,
  type ExcepcionDisponibilidad,
  type FranjaHorarioPeluqueroDisponibilidad,
  obtenerDiaSemanaCordoba,
} from './disponibilidad';

export class DisponibilidadNoEncontradoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'DisponibilidadNoEncontradoError';
  }
}

export class DisponibilidadValidacionError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'DisponibilidadValidacionError';
  }
}

/**
 * Clasifica de forma genérica (sin exponer jamás el campo interno `motivo`) por qué
 * una consulta pública de disponibilidad devolvió `slots = []`.
 */
export function resolverMotivoSinDisponibilidad(params: {
  tieneSlots: boolean;
  localAbiertoHabitualmenteDia: boolean;
  peluquerosEvaluadosIds: readonly string[];
  horariosPeluqueroDia: readonly FranjaHorarioPeluqueroDisponibilidad[];
  excepcionesFecha: readonly ExcepcionDisponibilidad[];
}): MotivoSinDisponibilidad | null {
  if (params.tieneSlots) {
    return null;
  }

  if (!params.localAbiertoHabitualmenteDia) {
    return 'DIA_HABITUAL_CERRADO';
  }

  const vigentes = params.excepcionesFecha.filter((e) => e.eliminado_el == null);
  const esDiaCompleto = (e: ExcepcionDisponibilidad) =>
    e.hora_inicio === null || e.hora_fin === null;

  if (vigentes.some((e) => e.peluquero_id === null && esDiaCompleto(e))) {
    return 'LOCAL_CERRADO_EXCEPCION';
  }

  const tieneExcepcionDiaCompletoPeluquero = (peluqueroId: string) =>
    vigentes.some((e) => e.peluquero_id === peluqueroId && esDiaCompleto(e));

  const evaluados = params.peluquerosEvaluadosIds;
  if (evaluados.length > 0) {
    if (evaluados.every(tieneExcepcionDiaCompletoPeluquero)) {
      return 'PELUQUERO_NO_ATIENDE_EXCEPCION';
    }

    const conHorarioDia = evaluados.filter((id) =>
      params.horariosPeluqueroDia.some(
        (h) => h.eliminado_el == null && h.peluquero_id === id,
      ),
    );
    if (conHorarioDia.length === 0) {
      return 'PELUQUERO_DIA_HABITUAL_CERRADO';
    }
    if (conHorarioDia.every(tieneExcepcionDiaCompletoPeluquero)) {
      return 'PELUQUERO_NO_ATIENDE_EXCEPCION';
    }
  }

  return 'SIN_CUPOS';
}

export async function obtenerDisponibilidadPublica(
  env: EnvBindings,
  negocioId: string,
  query: ConsultarDisponibilidadPublicaQuery,
  ahora: Date = new Date(),
): Promise<DisponibilidadPublicaData> {
  const {
    fecha,
    servicio_id: servicioId,
    peluquero_id: peluqueroFiltroId,
    excluir_token: excluirToken,
  } = query;
  const diaSemana = obtenerDiaSemanaCordoba(fecha);

  const rangoDiaInicioUtcIso = cordobaLocalAIsoUtc(fecha, '00:00');
  const rangoDiaFinUtcIso = cordobaLocalAIsoUtc(
    sumarDiasCalendario(fecha, 1),
    '00:00',
  );

  const [insumos, turnoExcluido] = await Promise.all([
    obtenerInsumosDisponibilidadNegocio(env, {
      negocioId,
      fecha,
      diaSemana,
      servicioId,
      rangoDiaInicioUtcIso,
      rangoDiaFinUtcIso,
    }),
    excluirToken
      ? buscarTurnoConfirmadoVigentePorToken(env, {
          negocioId,
          token: excluirToken,
        })
      : Promise.resolve(null),
  ]);

  const servicioBase = insumos.serviciosActivos.find((s) => s.id === servicioId);
  if (!servicioBase) {
    throw new DisponibilidadNoEncontradoError(
      'El servicio solicitado no existe o no se encuentra disponible.',
    );
  }

  // Al reprogramar se usa la duración congelada del turno y se ignora su propio bloqueo.
  const servicio =
    turnoExcluido && turnoExcluido.servicio_id === servicioId
      ? {
          ...servicioBase,
          duracion_minutos: turnoExcluido.duracion_minutos_historica,
        }
      : servicioBase;
  const turnosParaCalculo = turnoExcluido
    ? insumos.turnosConfirmadosRango.filter((t) => t.id !== turnoExcluido.id)
    : insumos.turnosConfirmadosRango;

  const duracionMinimaLocal = Math.min(
    ...insumos.serviciosActivos.map((s) => s.duracion_minutos),
  );

  const peluquerosHabilitados = insumos.peluquerosActivos.filter((p) =>
    insumos.peluqueroIdsDelServicio.has(p.id),
  );

  if (peluqueroFiltroId !== null) {
    const existeEnEquipoActivo = insumos.peluquerosActivos.some(
      (p) => p.id === peluqueroFiltroId,
    );
    if (!existeEnEquipoActivo) {
      throw new DisponibilidadNoEncontradoError(
        'El profesional seleccionado no existe o no se encuentra activo.',
      );
    }

    const habilitadoParaServicio = peluquerosHabilitados.some(
      (p) => p.id === peluqueroFiltroId,
    );
    if (!habilitadoParaServicio) {
      throw new DisponibilidadValidacionError(
        'El profesional seleccionado no realiza el servicio elegido.',
      );
    }
  }

  const peluquerosHabilitadosIds = peluquerosHabilitados.map((p) => p.id);

  const calculada = calcularDisponibilidad({
    fecha,
    duracionMinutos: servicio.duracion_minutos,
    peluquerosHabilitadosIds,
    horariosPeluquero: insumos.horariosPeluqueroDia,
    excepciones: insumos.excepcionesFecha,
    turnos: turnosParaCalculo,
    peluqueroId: peluqueroFiltroId,
    duracionMinimaServicioMinutos: duracionMinimaLocal,
    duracionesServiciosPorPeluquero: insumos.duracionesServiciosPorPeluquero,
    ahora,
  });

  const peluquerosEvaluadosIds =
    peluqueroFiltroId !== null ? [peluqueroFiltroId] : peluquerosHabilitadosIds;

  const motivoSinDisponibilidad = resolverMotivoSinDisponibilidad({
    tieneSlots: calculada.slots.length > 0,
    localAbiertoHabitualmenteDia: insumos.localAbiertoHabitualmenteDia,
    peluquerosEvaluadosIds,
    horariosPeluqueroDia: insumos.horariosPeluqueroDia,
    excepcionesFecha: insumos.excepcionesFecha,
  });

  return {
    fecha: calculada.fecha,
    dia_semana: calculada.dia_semana,
    servicio,
    duracion_minima_local_minutos: duracionMinimaLocal,
    peluquero_filtro_id: peluqueroFiltroId,
    peluqueros_habilitados: peluquerosHabilitados,
    slots: calculada.slots,
    motivo_sin_disponibilidad: motivoSinDisponibilidad,
  };
}
