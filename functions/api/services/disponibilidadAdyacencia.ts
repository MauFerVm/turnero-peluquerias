import { horaAMinutos } from '../../../shared/schemas/horarios';
import { cordobaLocalAIsoUtc, sumarDiasCalendario } from '../utils/timezone';
import {
  type IntervaloMinutosDia,
  PASO_SLOT_MINUTOS,
  type SlotPeluquero,
  type TurnoOcupadoDisponibilidad,
} from './disponibilidad';

const MINUTOS_POR_DIA = 24 * 60;

/**
 * Extrae los intervalos `[inicio, fin)` en minutos locales de Córdoba de los turnos
 * `confirmado` (y no eliminados) de un profesional en `fechaIso`.
 */
export function extraerIntervalosTurnosConfirmadosDia(
  fechaIso: string,
  peluqueroId: string,
  turnos: readonly TurnoOcupadoDisponibilidad[],
): IntervaloMinutosDia[] {
  const diaInicioUtcMs = Date.parse(cordobaLocalAIsoUtc(fechaIso, '00:00'));
  const diaFinUtcMs = Date.parse(
    cordobaLocalAIsoUtc(sumarDiasCalendario(fechaIso, 1), '00:00'),
  );

  const intervalos: IntervaloMinutosDia[] = [];
  for (const turno of turnos) {
    if (turno.peluquero_id !== peluqueroId || turno.eliminado_el != null) {
      continue;
    }
    if (turno.estado !== undefined && turno.estado !== 'confirmado') {
      continue;
    }
    const inicioMs = Date.parse(turno.fecha_hora_inicio);
    const finMs = Date.parse(turno.fecha_hora_fin);
    if (finMs <= inicioMs || inicioMs >= diaFinUtcMs || finMs <= diaInicioUtcMs) {
      continue;
    }
    const inicio = Math.max(0, Math.floor((inicioMs - diaInicioUtcMs) / 60_000));
    const fin = Math.min(
      MINUTOS_POR_DIA,
      Math.ceil((finMs - diaInicioUtcMs) / 60_000),
    );
    if (fin > inicio) {
      intervalos.push({ inicio, fin });
    }
  }
  return intervalos;
}

export function construirSetBordesTurnos(
  turnosDia: readonly IntervaloMinutosDia[],
): ReadonlySet<number> {
  const bordes = new Set<number>();
  for (const t of turnosDia) {
    bordes.add(t.inicio);
    bordes.add(t.fin);
  }
  return bordes;
}

/**
 * Regla anti-huecos muertos (Paso 5.2):
 * - Marca `es_adyacente = true` cuando el candidato queda pegado al inicio o fin de un turno existente.
 * - Si se informa `duracionMinimaServicioMinutos`, oculta los candidatos que dejan dentro de su
 *   tramo libre un hueco menor a la duración del servicio activo más corto del local.
 * - Si un tramo libre es ajustado (`duracion <= tramo < duracion + minDuracion`, donde a lo sumo
 *   entra 1 cita), prioriza los candidatos pegados a turnos existentes (o a los bordes del tramo)
 *   para no bloquear innecesariamente esa ventana ni dejar huecos intermedios frente a un turno.
 */
export function filtrarSlotsPeluqueroSinHuecosMuertos(params: {
  intervalosLibres: readonly IntervaloMinutosDia[];
  slotsBase: readonly SlotPeluquero[];
  bordesTurnos: ReadonlySet<number>;
  duracionMinimaServicioMinutos?: number | null;
}): SlotPeluquero[] {
  const {
    intervalosLibres,
    slotsBase,
    bordesTurnos,
    duracionMinimaServicioMinutos = null,
  } = params;

  const anotados = slotsBase.map((slot) => ({
    ...slot,
    es_adyacente:
      bordesTurnos.has(slot.inicio_minutos) || bordesTurnos.has(slot.fin_minutos),
  }));

  if (
    !duracionMinimaServicioMinutos ||
    duracionMinimaServicioMinutos <= PASO_SLOT_MINUTOS
  ) {
    return anotados;
  }

  const minDuracion = duracionMinimaServicioMinutos;
  const resultado: SlotPeluquero[] = [];

  for (const tramo of intervalosLibres) {
    const inicioGrillaTramo =
      Math.ceil(tramo.inicio / PASO_SLOT_MINUTOS) * PASO_SLOT_MINUTOS;
    const candidatosTramo = anotados.filter(
      (s) => s.inicio_minutos >= tramo.inicio && s.fin_minutos <= tramo.fin,
    );

    if (candidatosTramo.length === 0) {
      continue;
    }

    const sinHuecosMuertos = candidatosTramo.filter((slot) => {
      const huecoIzq = slot.inicio_minutos - inicioGrillaTramo;
      const huecoDer = tramo.fin - slot.fin_minutos;
      const muertoIzq = huecoIzq > 0 && huecoIzq < minDuracion;
      const muertoDer = huecoDer > 0 && huecoDer < minDuracion;
      return !muertoIzq && !muertoDer;
    });

    if (sinHuecosMuertos.length > 0) {
      resultado.push(...sinHuecosMuertos);
      continue;
    }

    // Bolsillo ajustado donde solo cabe 1 turno: priorizar pegados a turnos existentes
    const pegadosATurno = candidatosTramo.filter((s) => s.es_adyacente);
    if (pegadosATurno.length > 0) {
      resultado.push(...pegadosATurno);
      continue;
    }

    resultado.push(candidatosTramo[0]!);
  }

  return resultado;
}

export interface AsignarPeluqueroOptimoParams {
  /** Fecha del turno en `America/Argentina/Cordoba` (`YYYY-MM-DD`). */
  fecha: string;
  /** Hora de inicio del slot en Córdoba (`HH:mm`). */
  horaInicio: string;
  /** Hora de fin del slot en Córdoba (`HH:mm`, donde `'00:00'` al cierre representa `24:00`). */
  horaFin: string;
  /** IDs de profesionales habilitados y libres para ese slot exacto. */
  peluquerosDisponiblesIds: readonly string[];
  /** Turnos del día (solo cuentan los `confirmado` y no eliminados). */
  turnos?: readonly TurnoOcupadoDisponibilidad[];
}

/**
 * Asignación inteligente para *"Cualquiera disponible"* (Paso 5.2):
 * 1.º Prioriza profesionales donde el horario elegido quede pegado (adyacente) a un turno confirmado.
 * 2.º Desempata por menor carga confirmada del día en minutos (y luego menor cantidad de citas).
 * 3.º Desempate final determinístico respetando el orden de `peluquerosDisponiblesIds`.
 */
export function asignarPeluqueroOptimo(
  params: AsignarPeluqueroOptimoParams,
): string | null {
  const {
    fecha,
    horaInicio,
    horaFin,
    peluquerosDisponiblesIds,
    turnos = [],
  } = params;

  const candidatos = [...new Set(peluquerosDisponiblesIds)];
  if (candidatos.length === 0) {
    return null;
  }
  if (candidatos.length === 1) {
    return candidatos[0]!;
  }

  const slotInicioMin = horaAMinutos(horaInicio);
  const finRaw = horaAMinutos(horaFin);
  const slotFinMin = finRaw === 0 && slotInicioMin > 0 ? MINUTOS_POR_DIA : finRaw;

  const evaluados = candidatos.map((peluqueroId, ordenOriginal) => {
    const turnosDia = extraerIntervalosTurnosConfirmadosDia(
      fecha,
      peluqueroId,
      turnos,
    );
    const esAdyacente = turnosDia.some(
      (t) => t.fin === slotInicioMin || t.inicio === slotFinMin,
    );
    const minutosCargaDia = turnosDia.reduce(
      (acc, t) => acc + (t.fin - t.inicio),
      0,
    );

    return {
      peluqueroId,
      esAdyacente,
      minutosCargaDia,
      cantidadTurnosDia: turnosDia.length,
      ordenOriginal,
    };
  });

  evaluados.sort((a, b) => {
    if (a.esAdyacente !== b.esAdyacente) {
      return a.esAdyacente ? -1 : 1;
    }
    if (a.minutosCargaDia !== b.minutosCargaDia) {
      return a.minutosCargaDia - b.minutosCargaDia;
    }
    if (a.cantidadTurnosDia !== b.cantidadTurnosDia) {
      return a.cantidadTurnosDia - b.cantidadTurnosDia;
    }
    return a.ordenOriginal - b.ordenOriginal;
  });

  return evaluados[0]!.peluqueroId;
}
