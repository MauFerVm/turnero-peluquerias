import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  guardarHorariosSemanaSchema,
  horaAMinutos,
  normalizarHoraMinuto,
  NOMBRES_DIA_SEMANA,
} from './horarios';

/**
 * Lógica compartida (front + back) del Paso 4.2: horarios individuales de cada
 * peluquero (`horarios_peluquero`) contenidos dentro de `horarios_negocio`
 * y recorte automático en cascada cuando el local achica su horario.
 *
 * Todas las funciones son puras (sin acceso a BD ni a la red).
 */

/** Mismo esquema semanal que el local: franjas HH:mm, fin > inicio y sin solapamientos por día. */
export const guardarHorariosPeluqueroSchema = guardarHorariosSemanaSchema;

export interface FranjaBase {
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
}

export interface FranjaConId extends FranjaBase {
  id: string;
}

export interface PlanRecorteCascada {
  /** IDs originales a archivar con soft delete (franjas recortadas o que quedaron vacías). */
  archivar_ids: string[];
  /** Franjas resultantes (intersección con el local) a insertar en reemplazo de las archivadas. */
  insertar: FranjaBase[];
  franjas_recortadas: number;
  franjas_eliminadas: number;
  dias_afectados: DiaSemana[];
}

export function minutosAHoraMinuto(totalMinutos: number): string {
  const horas = Math.floor(totalMinutos / 60);
  const minutos = totalMinutos % 60;
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

export function agruparPorDia<T extends { dia_semana: DiaSemana }>(
  franjas: readonly T[],
): Record<DiaSemana, T[]> {
  const mapa: Record<DiaSemana, T[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
  };
  for (const franja of franjas) {
    mapa[franja.dia_semana].push(franja);
  }
  return mapa;
}

interface IntervaloMinutos {
  inicio: number;
  fin: number;
}

/** Ordena y fusiona franjas contiguas/superpuestas (p. ej. 09–13 y 13–20 → 09–20). */
function fusionarIntervalos(
  franjas: ReadonlyArray<{ hora_inicio: string; hora_fin: string }>,
): IntervaloMinutos[] {
  const ordenados = franjas
    .map((f) => ({
      inicio: horaAMinutos(f.hora_inicio),
      fin: horaAMinutos(f.hora_fin),
    }))
    .filter((i) => i.fin > i.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  const fusionados: IntervaloMinutos[] = [];
  for (const actual of ordenados) {
    const ultimo = fusionados[fusionados.length - 1];
    if (ultimo && actual.inicio <= ultimo.fin) {
      ultimo.fin = Math.max(ultimo.fin, actual.fin);
    } else {
      fusionados.push({ ...actual });
    }
  }
  return fusionados;
}

/** Texto legible del rango del local para un día: "09:00–13:00 · 16:00–20:00" o "Cerrado". */
export function describirRangoLocalDia(
  dia: DiaSemana,
  franjasNegocio: readonly FranjaBase[],
): string {
  const delDia = franjasNegocio.filter((f) => f.dia_semana === dia);
  const intervalos = fusionarIntervalos(delDia);
  if (intervalos.length === 0) {
    return 'Cerrado';
  }
  return intervalos
    .map((i) => `${minutosAHoraMinuto(i.inicio)}–${minutosAHoraMinuto(i.fin)}`)
    .join(' · ');
}

/**
 * Valida que todas las franjas de un día queden estrictamente dentro de UNA franja
 * (continua) del local para ese mismo día. Devuelve el mensaje de error o `null`.
 */
export function validarContencionDia(
  dia: DiaSemana,
  franjasPeluqueroDia: ReadonlyArray<{ hora_inicio: string; hora_fin: string }>,
  franjasNegocio: readonly FranjaBase[],
): string | null {
  if (franjasPeluqueroDia.length === 0) {
    return null;
  }

  const localDia = fusionarIntervalos(
    franjasNegocio.filter((f) => f.dia_semana === dia),
  );
  const rangoLocal = describirRangoLocalDia(dia, franjasNegocio);

  for (const franja of franjasPeluqueroDia) {
    const inicio = horaAMinutos(franja.hora_inicio);
    const fin = horaAMinutos(franja.hora_fin);
    const contenida = localDia.some((l) => inicio >= l.inicio && fin <= l.fin);

    if (!contenida) {
      const inicioTxt = normalizarHoraMinuto(franja.hora_inicio);
      const finTxt = normalizarHoraMinuto(franja.hora_fin);
      return localDia.length === 0
        ? `El local está cerrado el ${NOMBRES_DIA_SEMANA[dia]}: no se pueden asignar horarios al profesional ese día.`
        : `La franja ${inicioTxt}–${finTxt} del ${NOMBRES_DIA_SEMANA[dia]} queda fuera del horario del local (${rangoLocal}).`;
    }
  }

  return null;
}

/** Valida la contención de todo el esquema semanal. Devuelve el primer error o `null`. */
export function validarContencionEnHorarioLocal(
  franjasPeluquero: readonly FranjaBase[],
  franjasNegocio: readonly FranjaBase[],
): string | null {
  const porDia = agruparPorDia(franjasPeluquero);
  for (const dia of DIAS_SEMANA_ORDEN_UI) {
    const error = validarContencionDia(dia, porDia[dia], franjasNegocio);
    if (error) {
      return error;
    }
  }
  return null;
}

/**
 * Recorte en cascada: calcula, para las franjas vigentes de UN peluquero, la
 * intersección por día con el nuevo horario del local.
 * - Sin cambios → la franja se conserva intacta (no aparece en el plan).
 * - Intersección parcial → se archiva la original y se inserta la(s) pieza(s) recortada(s).
 * - Intersección vacía (o local cerrado ese día) → se archiva (soft delete) sin reemplazo.
 */
export function calcularRecorteEnCascada(
  franjasPeluquero: readonly FranjaConId[],
  franjasNegocio: readonly FranjaBase[],
): PlanRecorteCascada {
  const localPorDia = agruparPorDia(franjasNegocio);
  const localFusionado: Record<DiaSemana, IntervaloMinutos[]> = {
    0: fusionarIntervalos(localPorDia[0]),
    1: fusionarIntervalos(localPorDia[1]),
    2: fusionarIntervalos(localPorDia[2]),
    3: fusionarIntervalos(localPorDia[3]),
    4: fusionarIntervalos(localPorDia[4]),
    5: fusionarIntervalos(localPorDia[5]),
    6: fusionarIntervalos(localPorDia[6]),
  };

  const plan: PlanRecorteCascada = {
    archivar_ids: [],
    insertar: [],
    franjas_recortadas: 0,
    franjas_eliminadas: 0,
    dias_afectados: [],
  };
  const diasAfectados = new Set<DiaSemana>();

  for (const franja of franjasPeluquero) {
    const inicio = horaAMinutos(franja.hora_inicio);
    const fin = horaAMinutos(franja.hora_fin);

    const piezas: IntervaloMinutos[] = [];
    for (const local of localFusionado[franja.dia_semana]) {
      const desde = Math.max(inicio, local.inicio);
      const hasta = Math.min(fin, local.fin);
      if (hasta > desde) {
        piezas.push({ inicio: desde, fin: hasta });
      }
    }

    const sinCambios =
      piezas.length === 1 && piezas[0]!.inicio === inicio && piezas[0]!.fin === fin;
    if (sinCambios) {
      continue;
    }

    plan.archivar_ids.push(franja.id);
    diasAfectados.add(franja.dia_semana);

    if (piezas.length === 0) {
      plan.franjas_eliminadas += 1;
      continue;
    }

    plan.franjas_recortadas += 1;
    for (const pieza of piezas) {
      plan.insertar.push({
        dia_semana: franja.dia_semana,
        hora_inicio: minutosAHoraMinuto(pieza.inicio),
        hora_fin: minutosAHoraMinuto(pieza.fin),
      });
    }
  }

  plan.dias_afectados = DIAS_SEMANA_ORDEN_UI.filter((d) => diasAfectados.has(d));
  return plan;
}
