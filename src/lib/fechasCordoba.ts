import {
  type DiaSemana,
  NOMBRES_DIA_SEMANA,
} from '../../shared/schemas/horarios';
import type { HorarioPublicoNegocioItem } from '../../shared/schemas/negocio';

export const ZONA_HORARIA_CORDOBA = 'America/Argentina/Cordoba';

const NOMBRES_MES_CORTO = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

const NOMBRES_MES_LARGO = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

const cordobaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_CORDOBA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Devuelve la fecha actual (`YYYY-MM-DD`) en `America/Argentina/Cordoba`,
 * independientemente del huso horario configurado en el dispositivo del cliente.
 */
export function obtenerHoyCordobaFrontend(now: Date = new Date()): string {
  try {
    const parts = cordobaDateFormatter.formatToParts(now);
    let year = '';
    let month = '';
    let day = '';
    for (const part of parts) {
      if (part.type === 'year') year = part.value;
      if (part.type === 'month') month = part.value;
      if (part.type === 'day') day = part.value;
    }
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback local si el navegador no soporta formatToParts con timeZone
  }

  const y = String(now.getFullYear()).padStart(4, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Suma días calendario a una fecha `YYYY-MM-DD` sin corrimientos de huso horario. */
export function sumarDiasIso(fechaIso: string, dias: number): string {
  const [anioStr, mesStr, diaStr] = fechaIso.split('-');
  const utcDate = new Date(
    Date.UTC(Number(anioStr), Number(mesStr) - 1, Number(diaStr) + dias),
  );
  const y = String(utcDate.getUTCFullYear()).padStart(4, '0');
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Obtiene el `DiaSemana` (`0` = Domingo … `6` = Sábado) de una fecha `YYYY-MM-DD`. */
export function obtenerDiaSemanaDeFechaIso(fechaIso: string): DiaSemana {
  const [anioStr, mesStr, diaStr] = fechaIso.split('-');
  const utcNoon = new Date(
    Date.UTC(Number(anioStr), Number(mesStr) - 1, Number(diaStr), 12, 0, 0),
  );
  return utcNoon.getUTCDay() as DiaSemana;
}

/** Formatea `YYYY-MM-DD` como `DD/MM/YYYY`. */
export function formatearFechaCortaArgentina(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-');
  if (!anio || !mes || !dia) {
    return fechaIso;
  }
  return `${dia}/${mes}/${anio}`;
}

/** Formatea `YYYY-MM-DD` como `Martes 29 de diciembre de 2026`. */
export function formatearFechaHumanaArgentina(fechaIso: string): string {
  const [anioStr, mesStr, diaStr] = fechaIso.split('-');
  const mesIdx = Number(mesStr) - 1;
  const diaNum = Number(diaStr);
  const nombreMes = NOMBRES_MES_LARGO[mesIdx];
  if (!anioStr || !nombreMes || !Number.isFinite(diaNum)) {
    return fechaIso;
  }
  const diaSemana = obtenerDiaSemanaDeFechaIso(fechaIso);
  return `${NOMBRES_DIA_SEMANA[diaSemana]} ${diaNum} de ${nombreMes} de ${anioStr}`;
}

/**
 * Sugiere la primera fecha (`>= hoyIso`) cuyo día de semana tenga franjas de apertura
 * en `horarios_negocio` dentro de los próximos 7 días (o `hoyIso` si no hay horarios cargados).
 */
export function obtenerPrimeraFechaAbiertaSugerida(
  hoyIso: string,
  horarios: readonly HorarioPublicoNegocioItem[],
): string {
  if (horarios.length === 0) {
    return hoyIso;
  }

  const diasAbiertos = new Set<DiaSemana>(horarios.map((h) => h.dia_semana));
  for (let offset = 0; offset < 7; offset++) {
    const candidata = sumarDiasIso(hoyIso, offset);
    if (diasAbiertos.has(obtenerDiaSemanaDeFechaIso(candidata))) {
      return candidata;
    }
  }

  return hoyIso;
}

export interface DiaRapidoReservaItem {
  fechaIso: string;
  diaSemana: DiaSemana;
  etiquetaSuperior: string;
  diaNumero: string;
  mesCorto: string;
  abiertoEnLocal: boolean;
}

export function generarDiasRapidosReserva(
  hoyIso: string,
  cantidadDias: number,
  horarios: readonly HorarioPublicoNegocioItem[],
): DiaRapidoReservaItem[] {
  const tieneHorariosConfigurados = horarios.length > 0;
  const diasAbiertos = new Set<DiaSemana>(horarios.map((h) => h.dia_semana));
  const items: DiaRapidoReservaItem[] = [];

  for (let i = 0; i < cantidadDias; i++) {
    const fechaIso = sumarDiasIso(hoyIso, i);
    const diaSemana = obtenerDiaSemanaDeFechaIso(fechaIso);
    const [, mesStr, diaStr] = fechaIso.split('-');
    const mesCorto = NOMBRES_MES_CORTO[Number(mesStr) - 1] ?? '';

    const etiquetaSuperior =
      i === 0
        ? 'Hoy'
        : i === 1
          ? 'Mañana'
          : NOMBRES_DIA_SEMANA[diaSemana].slice(0, 3);

    items.push({
      fechaIso,
      diaSemana,
      etiquetaSuperior,
      diaNumero: String(Number(diaStr)),
      mesCorto,
      abiertoEnLocal:
        !tieneHorariosConfigurados || diasAbiertos.has(diaSemana),
    });
  }

  return items;
}
