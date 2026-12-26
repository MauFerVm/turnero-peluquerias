import { esFechaCalendarioValida } from '../../../shared/schemas/excepciones';
import { type DiaSemana, horaAMinutos } from '../../../shared/schemas/horarios';
import { minutosAHoraMinuto } from '../../../shared/schemas/horariosPeluquero';
import {
  cordobaLocalAIsoUtc,
  obtenerFechaHoraCordoba,
  sumarDiasCalendario,
} from '../utils/timezone';
import {
  asignarPeluqueroOptimo,
  construirSetBordesTurnos,
  filtrarSlotsPeluqueroSinHuecosMuertos,
} from './disponibilidadAdyacencia';

export { asignarPeluqueroOptimo, filtrarSlotsPeluqueroSinHuecosMuertos };
export type { AsignarPeluqueroOptimoParams } from './disponibilidadAdyacencia';

export const PASO_SLOT_MINUTOS = 15;
const MINUTOS_POR_DIA = 24 * 60;

export type EstadoTurnoDisponibilidad =
  | 'confirmado'
  | 'completado'
  | 'ausente'
  | 'cancelado_por_cliente'
  | 'cancelado_por_peluquero';

export interface FranjaHorarioPeluqueroDisponibilidad {
  peluquero_id: string;
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
  eliminado_el?: string | null;
}

export interface ExcepcionDisponibilidad {
  peluquero_id: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string | null;
  hora_fin: string | null;
  eliminado_el?: string | null;
}

export interface TurnoOcupadoDisponibilidad {
  peluquero_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado?: EstadoTurnoDisponibilidad;
  eliminado_el?: string | null;
}

export interface IntervaloMinutosDia {
  /** Minutos desde las `00:00` en Córdoba (inclusivo). */
  inicio: number;
  /** Minutos desde las `00:00` en Córdoba (exclusivo). */
  fin: number;
}

export interface SlotPeluquero {
  inicio_minutos: number;
  fin_minutos: number;
  hora_inicio: string;
  hora_fin: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  es_adyacente: boolean;
}

export interface SlotDisponible {
  hora_inicio: string;
  hora_fin: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  es_adyacente: boolean;
  peluqueros_disponibles_ids: string[];
  peluquero_recomendado_id: string | null;
}

export interface DisponibilidadPorPeluquero {
  peluquero_id: string;
  intervalos_libres: IntervaloMinutosDia[];
  slots: SlotPeluquero[];
}

export interface CalcularDisponibilidadParams {
  /** Fecha solicitada en `America/Argentina/Cordoba` (`YYYY-MM-DD`). */
  fecha: string;
  /** Duración del servicio en minutos (`>= 15` y múltiplo de `15`). */
  duracionMinutos: number;
  /** IDs de profesionales activos (`es_peluquero = true`) habilitados para el servicio. */
  peluquerosHabilitadosIds: readonly string[];
  /** Esquemas semanales `horarios_peluquero` vigentes. */
  horariosPeluquero: readonly FranjaHorarioPeluqueroDisponibilidad[];
  /** Excepciones `excepciones_agenda` globales (`peluquero_id = null`) e individuales. */
  excepciones?: readonly ExcepcionDisponibilidad[];
  /** Turnos existentes (solo bloquean los que están en estado `confirmado` y no eliminados). */
  turnos?: readonly TurnoOcupadoDisponibilidad[];
  /** Filtro opcional cuando el cliente elige un profesional puntual. */
  peluqueroId?: string | null;
  /**
   * Duración en minutos del servicio activo más corto del local (Paso 5.2).
   * Cuando se informa, activa el filtro anti-huecos muertos ocultando candidatos
   * que dejen huecos menores a este umbral.
   */
  duracionMinimaServicioMinutos?: number | null;
  /** Instante actual de referencia para descartar horarios pasados (por defecto `new Date()`). */
  ahora?: Date | string;
}

export interface ResultadoDisponibilidad {
  fecha: string;
  dia_semana: DiaSemana;
  duracion_minutos: number;
  slots: SlotDisponible[];
  por_peluquero: DisponibilidadPorPeluquero[];
}

/** Obtiene `dia_semana` (`0 = Domingo .. 6 = Sábado`) de una fecha `YYYY-MM-DD` sin depender del huso del host. */
export function obtenerDiaSemanaCordoba(fechaIso: string): DiaSemana {
  const [anioStr, mesStr, diaStr] = fechaIso.split('-');
  return new Date(
    Date.UTC(Number(anioStr), Number(mesStr) - 1, Number(diaStr), 12, 0, 0),
  ).getUTCDay() as DiaSemana;
}

function minutoDelDiaAIsoUtc(fechaIso: string, totalMinutos: number): string {
  if (totalMinutos >= MINUTOS_POR_DIA) {
    return cordobaLocalAIsoUtc(
      sumarDiasCalendario(fechaIso, 1),
      minutosAHoraMinuto(totalMinutos - MINUTOS_POR_DIA),
    );
  }
  return cordobaLocalAIsoUtc(fechaIso, minutosAHoraMinuto(totalMinutos));
}

/** Ordena, acota a `[0, 1440]` y fusiona intervalos contiguos o superpuestos. */
export function fusionarIntervalosDia(
  intervalos: readonly IntervaloMinutosDia[],
): IntervaloMinutosDia[] {
  const limpios = intervalos
    .map((i) => ({
      inicio: Math.max(0, i.inicio),
      fin: Math.min(MINUTOS_POR_DIA, i.fin),
    }))
    .filter((i) => i.fin > i.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  const resultado: IntervaloMinutosDia[] = [];
  for (const actual of limpios) {
    const previo = resultado[resultado.length - 1];
    if (previo && actual.inicio <= previo.fin) {
      previo.fin = Math.max(previo.fin, actual.fin);
    } else {
      resultado.push({ ...actual });
    }
  }
  return resultado;
}

/** Resta una lista de bloqueos `[inicio, fin)` de los intervalos base de atención. */
export function restarBloqueosDeIntervalos(
  base: readonly IntervaloMinutosDia[],
  bloqueos: readonly IntervaloMinutosDia[],
): IntervaloMinutosDia[] {
  let disponibles = fusionarIntervalosDia(base);
  if (disponibles.length === 0) return [];

  for (const bloqueo of fusionarIntervalosDia(bloqueos)) {
    const siguiente: IntervaloMinutosDia[] = [];
    for (const tramo of disponibles) {
      if (bloqueo.fin <= tramo.inicio || bloqueo.inicio >= tramo.fin) {
        siguiente.push(tramo);
        continue;
      }
      if (bloqueo.inicio > tramo.inicio) {
        siguiente.push({ inicio: tramo.inicio, fin: bloqueo.inicio });
      }
      if (bloqueo.fin < tramo.fin) {
        siguiente.push({ inicio: bloqueo.fin, fin: tramo.fin });
      }
    }
    disponibles = siguiente;
    if (disponibles.length === 0) break;
  }
  return disponibles;
}

function generarCandidatosCada15Min(
  fechaIso: string,
  intervalosLibres: readonly IntervaloMinutosDia[],
  duracionMinutos: number,
): SlotPeluquero[] {
  const slots: SlotPeluquero[] = [];
  for (const tramo of intervalosLibres) {
    let inicio = Math.ceil(tramo.inicio / PASO_SLOT_MINUTOS) * PASO_SLOT_MINUTOS;
    while (inicio + duracionMinutos <= tramo.fin) {
      const fin = inicio + duracionMinutos;
      slots.push({
        inicio_minutos: inicio,
        fin_minutos: fin,
        hora_inicio: minutosAHoraMinuto(inicio),
        hora_fin: minutosAHoraMinuto(fin % MINUTOS_POR_DIA),
        fecha_hora_inicio: minutoDelDiaAIsoUtc(fechaIso, inicio),
        fecha_hora_fin: minutoDelDiaAIsoUtc(fechaIso, fin),
        es_adyacente: false,
      });
      inicio += PASO_SLOT_MINUTOS;
    }
  }
  return slots;
}

/**
 * Paso 5.1 — Cálculo base puro de slots disponibles:
 * - Opera íntegramente en `America/Argentina/Cordoba` (`UTC-3`).
 * - Descarta fechas y horarios ya pasados respecto a `ahora`.
 * - Considera únicamente `horarios_peluquero` de profesionales habilitados para el servicio.
 * - Resta `excepciones_agenda` (globales + individuales) y `turnos` en estado `confirmado`.
 * - Genera candidatos alineados cada 15 minutos donde quepa `duracionMinutos`.
 */
export function calcularDisponibilidad(
  params: CalcularDisponibilidadParams,
): ResultadoDisponibilidad {
  const {
    fecha,
    duracionMinutos,
    peluquerosHabilitadosIds,
    horariosPeluquero,
    excepciones = [],
    turnos = [],
    peluqueroId = null,
    duracionMinimaServicioMinutos = null,
    ahora = new Date(),
  } = params;

  if (!esFechaCalendarioValida(fecha)) {
    throw new Error(`La fecha "${fecha}" no es una fecha calendario válida (YYYY-MM-DD).`);
  }
  if (
    !Number.isInteger(duracionMinutos) ||
    duracionMinutos < PASO_SLOT_MINUTOS ||
    duracionMinutos % PASO_SLOT_MINUTOS !== 0
  ) {
    throw new Error(
      `La duración (${duracionMinutos}) debe ser un entero múltiplo de 15 minutos (>= 15).`,
    );
  }

  const diaSemana = obtenerDiaSemanaCordoba(fecha);
  const habilitadosUnicos = [...new Set(peluquerosHabilitadosIds)];
  const peluquerosEvaluados =
    peluqueroId !== null
      ? habilitadosUnicos.includes(peluqueroId)
        ? [peluqueroId]
        : []
      : habilitadosUnicos;

  const ahoraDate = typeof ahora === 'string' ? new Date(ahora) : ahora;
  const hoyCordoba = obtenerFechaHoraCordoba(ahoraDate).fecha;

  if (fecha < hoyCordoba || peluquerosEvaluados.length === 0) {
    return {
      fecha,
      dia_semana: diaSemana,
      duracion_minutos: duracionMinutos,
      slots: [],
      por_peluquero: peluquerosEvaluados.map((id) => ({
        peluquero_id: id,
        intervalos_libres: [],
        slots: [],
      })),
    };
  }

  const diaInicioUtcMs = Date.parse(cordobaLocalAIsoUtc(fecha, '00:00'));
  const diaFinUtcMs = Date.parse(cordobaLocalAIsoUtc(sumarDiasCalendario(fecha, 1), '00:00'));
  const minutoCorteHoy =
    fecha === hoyCordoba
      ? Math.max(0, Math.min(MINUTOS_POR_DIA, Math.ceil((ahoraDate.getTime() - diaInicioUtcMs) / 60_000)))
      : 0;

  const excepcionesDelDia = excepciones.filter(
    (e) => e.eliminado_el == null && e.fecha_inicio <= fecha && e.fecha_fin >= fecha,
  );

  const turnosConfirmadosDelDia = turnos.filter((t) => {
    if (t.eliminado_el != null || (t.estado !== undefined && t.estado !== 'confirmado')) {
      return false;
    }
    const inicioMs = Date.parse(t.fecha_hora_inicio);
    const finMs = Date.parse(t.fecha_hora_fin);
    return finMs > inicioMs && inicioMs < diaFinUtcMs && finMs > diaInicioUtcMs;
  });

  const porPeluquero: DisponibilidadPorPeluquero[] = [];
  const mapaSlots = new Map<number, SlotDisponible & { inicio_minutos: number }>();

  for (const idProfesional of peluquerosEvaluados) {
    const franjasDia = horariosPeluquero
      .filter(
        (h) =>
          h.eliminado_el == null &&
          h.peluquero_id === idProfesional &&
          h.dia_semana === diaSemana,
      )
      .map((h) => ({ inicio: horaAMinutos(h.hora_inicio), fin: horaAMinutos(h.hora_fin) }));

    if (franjasDia.length === 0) {
      porPeluquero.push({ peluquero_id: idProfesional, intervalos_libres: [], slots: [] });
      continue;
    }

    const bloqueos: IntervaloMinutosDia[] = [];
    if (minutoCorteHoy > 0) {
      bloqueos.push({ inicio: 0, fin: minutoCorteHoy });
    }

    for (const exc of excepcionesDelDia) {
      if (exc.peluquero_id !== null && exc.peluquero_id !== idProfesional) continue;
      bloqueos.push(
        exc.hora_inicio === null || exc.hora_fin === null
          ? { inicio: 0, fin: MINUTOS_POR_DIA }
          : { inicio: horaAMinutos(exc.hora_inicio), fin: horaAMinutos(exc.hora_fin) },
      );
    }

    const turnosPeluquero: IntervaloMinutosDia[] = [];
    for (const turno of turnosConfirmadosDelDia) {
      if (turno.peluquero_id !== idProfesional) continue;
      const intervaloTurno = {
        inicio: Math.max(0, Math.floor((Date.parse(turno.fecha_hora_inicio) - diaInicioUtcMs) / 60_000)),
        fin: Math.min(MINUTOS_POR_DIA, Math.ceil((Date.parse(turno.fecha_hora_fin) - diaInicioUtcMs) / 60_000)),
      };
      turnosPeluquero.push(intervaloTurno);
      bloqueos.push(intervaloTurno);
    }

    const intervalosLibres = restarBloqueosDeIntervalos(franjasDia, bloqueos);
    const slotsBase = generarCandidatosCada15Min(fecha, intervalosLibres, duracionMinutos);
    const slotsPeluquero = filtrarSlotsPeluqueroSinHuecosMuertos({
      intervalosLibres,
      slotsBase,
      bordesTurnos: construirSetBordesTurnos(turnosPeluquero),
      duracionMinimaServicioMinutos,
    });
    porPeluquero.push({
      peluquero_id: idProfesional,
      intervalos_libres: intervalosLibres,
      slots: slotsPeluquero,
    });

    for (const slot of slotsPeluquero) {
      const existente = mapaSlots.get(slot.inicio_minutos);
      if (existente) {
        existente.peluqueros_disponibles_ids.push(idProfesional);
        if (slot.es_adyacente) {
          existente.es_adyacente = true;
        }
      } else {
        mapaSlots.set(slot.inicio_minutos, {
          inicio_minutos: slot.inicio_minutos,
          hora_inicio: slot.hora_inicio,
          hora_fin: slot.hora_fin,
          fecha_hora_inicio: slot.fecha_hora_inicio,
          fecha_hora_fin: slot.fecha_hora_fin,
          es_adyacente: slot.es_adyacente,
          peluqueros_disponibles_ids: [idProfesional],
          peluquero_recomendado_id: null,
        });
      }
    }
  }

  const slots = [...mapaSlots.values()]
    .sort((a, b) => a.inicio_minutos - b.inicio_minutos)
    .map(({ inicio_minutos: _ignorado, ...slotPublico }) => ({
      ...slotPublico,
      peluquero_recomendado_id: asignarPeluqueroOptimo({
        fecha,
        horaInicio: slotPublico.hora_inicio,
        horaFin: slotPublico.hora_fin,
        peluquerosDisponiblesIds: slotPublico.peluqueros_disponibles_ids,
        turnos: turnosConfirmadosDelDia,
      }),
    }));

  return { fecha, dia_semana: diaSemana, duracion_minutos: duracionMinutos, slots, por_peluquero: porPeluquero };
}
