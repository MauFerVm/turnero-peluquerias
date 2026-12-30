import { horaAMinutos } from '../../../shared/schemas/horarios';
import { minutosAHoraMinuto } from '../../../shared/schemas/horariosPeluquero';
import { cordobaLocalAIsoUtc, sumarDiasCalendario } from '../utils/timezone';
import {
  type IntervaloMinutosDia,
  PASO_SLOT_MINUTOS,
  type SlotPeluquero,
  type TurnoOcupadoDisponibilidad,
} from './disponibilidad';

const MINUTOS_POR_DIA = 24 * 60;

function mcdEnterosPositivos(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const resto = x % y;
    x = y;
    y = resto;
  }
  return x;
}

/**
 * Calcula el paso dinámico de grilla (en minutos) de un profesional como el
 * Máximo Común Divisor (MCD) de las duraciones de los servicios activos que realiza.
 * Si no hay duraciones válidas de referencia, aplica fallback a `15` minutos.
 */
export function calcularPasoMcdMinutos(
  duraciones?: readonly number[] | null,
): number {
  if (!duraciones || duraciones.length === 0) {
    return PASO_SLOT_MINUTOS;
  }
  const validas = duraciones.filter(
    (d) =>
      Number.isInteger(d) &&
      d >= PASO_SLOT_MINUTOS &&
      d % PASO_SLOT_MINUTOS === 0,
  );
  if (validas.length === 0) {
    return PASO_SLOT_MINUTOS;
  }
  let acumulado = validas[0]!;
  for (let i = 1; i < validas.length; i++) {
    acumulado = mcdEnterosPositivos(acumulado, validas[i]!);
  }
  return acumulado >= PASO_SLOT_MINUTOS ? acumulado : PASO_SLOT_MINUTOS;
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

export function generarCandidatosConPaso(params: {
  fechaIso: string;
  franjasBase?: readonly IntervaloMinutosDia[];
  bordesFinAlineados?: ReadonlySet<number>;
  intervalosAgenda: readonly IntervaloMinutosDia[];
  duracionMinutos: number;
  pasoMinutos: number;
  minutoCorteHoy: number;
}): SlotPeluquero[] {
  const {
    fechaIso,
    franjasBase = [],
    bordesFinAlineados,
    intervalosAgenda,
    duracionMinutos,
    pasoMinutos,
    minutoCorteHoy,
  } = params;
  const slots: SlotPeluquero[] = [];

  for (const tramo of intervalosAgenda) {
    const franjaContenedora = franjasBase.find(
      (f) => tramo.inicio >= f.inicio && tramo.fin <= f.fin,
    );

    // Si el tramo arranca tras un turno web confirmado o excepción parcial limpia (múltiplo de 15 min),
    // se pega a ese borde; si proviene de un cliente de pasada no alineado (ej. fin 10:50),
    // mantiene la grilla anclada a múltiplos de `pasoMinutos` desde el inicio de la franja del profesional.
    let anclaGrilla: number;
    if (!franjaContenedora) {
      anclaGrilla =
        Math.ceil(tramo.inicio / PASO_SLOT_MINUTOS) * PASO_SLOT_MINUTOS;
    } else if (tramo.inicio === franjaContenedora.inicio) {
      anclaGrilla = franjaContenedora.inicio;
    } else if (
      bordesFinAlineados?.has(tramo.inicio) &&
      tramo.inicio % PASO_SLOT_MINUTOS === 0
    ) {
      anclaGrilla = tramo.inicio;
    } else {
      anclaGrilla = franjaContenedora.inicio;
    }

    const minimoInicio = Math.max(tramo.inicio, minutoCorteHoy);
    let inicio = anclaGrilla;
    if (minimoInicio > inicio) {
      inicio += Math.ceil((minimoInicio - inicio) / pasoMinutos) * pasoMinutos;
    }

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
      inicio += pasoMinutos;
    }
  }
  return slots;
}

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
 * Regla anti-huecos muertos (Paso 5.2 + paso dinámico MCD):
 * - Marca `es_adyacente = true` cuando el candidato queda pegado al inicio o fin de un turno existente.
 * - Si se informa `duracionMinimaServicioMinutos`, oculta los candidatos que dejan un hueco izquierdo
 *   menor a `minDuracion` o un hueco derecho menor a `minDuracion` que no sea un sobrante inevitable
 *   del paso dinámico (`huecoDerecho < paso`).
 * - Si un intervalo libre admite al menos 1 turno físicamente pero el filtro anti-huecos descarta
 *   todos sus candidatos, conserva los pegados a un turno existente o, en tramos aislados, el primer
 *   candidato pegado al inicio del intervalo.
 */
export function filtrarSlotsPeluqueroSinHuecosMuertos(params: {
  intervalosLibres: readonly IntervaloMinutosDia[];
  slotsBase: readonly SlotPeluquero[];
  bordesTurnos: ReadonlySet<number>;
  duracionMinimaServicioMinutos?: number | null;
  pasoMinutos?: number;
}): SlotPeluquero[] {
  const {
    intervalosLibres,
    slotsBase,
    bordesTurnos,
    duracionMinimaServicioMinutos = null,
    pasoMinutos = PASO_SLOT_MINUTOS,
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
  const paso = pasoMinutos >= PASO_SLOT_MINUTOS ? pasoMinutos : PASO_SLOT_MINUTOS;
  const resultado: SlotPeluquero[] = [];

  for (const tramo of intervalosLibres) {
    const candidatosTramo = anotados.filter(
      (s) => s.inicio_minutos >= tramo.inicio && s.fin_minutos <= tramo.fin,
    );

    if (candidatosTramo.length === 0) {
      continue;
    }

    const inicioReferenciaTramo = candidatosTramo[0]!.inicio_minutos;

    const sinHuecosMuertos = candidatosTramo.filter((slot) => {
      const huecoIzq = slot.inicio_minutos - inicioReferenciaTramo;
      const huecoDer = tramo.fin - slot.fin_minutos;
      const izquierdaValida = huecoIzq === 0 || huecoIzq >= minDuracion;
      const derechaValida =
        huecoDer === 0 || huecoDer >= minDuracion || huecoDer < paso;
      return izquierdaValida && derechaValida;
    });

    if (sinHuecosMuertos.length > 0) {
      resultado.push(...sinHuecosMuertos);
      continue;
    }

    // Resguardo para tramos donde solo cabe 1 turno físicamente: priorizar pegados
    // a turnos existentes y, si es un tramo aislado, conservar el primero al inicio.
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
