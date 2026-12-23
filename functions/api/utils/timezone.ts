/**
 * Utilidades de zona horaria (`America/Argentina/Cordoba`, UTC-3) y normalización
 * de teléfonos argentinos para enlaces directos de WhatsApp.
 * Compatible con Cloudflare Workers, Node.js y navegadores modernos.
 */

export const ZONA_HORARIA_CORDOBA = 'America/Argentina/Cordoba';
const OFFSET_CORDOBA_ISO = '-03:00';

const cordobaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_CORDOBA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export interface FechaHoraCordoba {
  /** Fecha local en Córdoba en formato `YYYY-MM-DD`. */
  fecha: string;
  /** Hora local en Córdoba en formato `HH:mm` (24 hs). */
  hora: string;
}

/** Extrae la fecha (`YYYY-MM-DD`) y hora (`HH:mm`) locales en `America/Argentina/Cordoba`. */
export function obtenerFechaHoraCordoba(instante: Date | string = new Date()): FechaHoraCordoba {
  const dateObj = typeof instante === 'string' ? new Date(instante) : instante;
  const parts = cordobaFormatter.formatToParts(dateObj);

  let year = '';
  let month = '';
  let day = '';
  let hour = '';
  let minute = '';

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = part.value;
        break;
      case 'month':
        month = part.value;
        break;
      case 'day':
        day = part.value;
        break;
      case 'hour':
        hour = part.value === '24' ? '00' : part.value;
        break;
      case 'minute':
        minute = part.value;
        break;
    }
  }

  return {
    fecha: `${year}-${month}-${day}`,
    hora: `${hour}:${minute}`,
  };
}

/** Devuelve la fecha actual en `America/Argentina/Cordoba` en formato `YYYY-MM-DD`. */
export function obtenerHoyCordoba(now: Date = new Date()): string {
  return obtenerFechaHoraCordoba(now).fecha;
}

/** Suma (o resta) días calendario a una fecha `YYYY-MM-DD` sin depender del huso del host. */
export function sumarDiasCalendario(fechaIso: string, dias: number): string {
  const [anioStr, mesStr, diaStr] = fechaIso.split('-');
  const utcDate = new Date(
    Date.UTC(Number(anioStr), Number(mesStr) - 1, Number(diaStr) + dias),
  );
  const y = String(utcDate.getUTCFullYear()).padStart(4, '0');
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Convierte una fecha (`YYYY-MM-DD`) y hora (`HH:mm`) expresadas en `America/Argentina/Cordoba`
 * (`UTC-3`) a un timestamp ISO en UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
 */
export function cordobaLocalAIsoUtc(fechaIso: string, horaMinuto: string): string {
  const hhmm = horaMinuto.trim().slice(0, 5);
  const date = new Date(`${fechaIso}T${hhmm}:00.000${OFFSET_CORDOBA_ISO}`);
  return date.toISOString();
}

/** Formatea `YYYY-MM-DD` como `DD/MM/YYYY` para mensajes legibles al cliente. */
export function formatearFechaArgentina(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-');
  if (!anio || !mes || !dia) {
    return fechaIso;
  }
  return `${dia}/${mes}/${anio}`;
}

/**
 * Normaliza un celular argentino a solo dígitos nacionales (sin espacios, guiones,
 * `+54`, `9`, `0` inicial ni `15` local), siguiendo la regla global del proyecto.
 */
export function normalizarCelularArgentina(valor: string): string {
  let digitos = valor.replace(/\D/g, '');

  if (digitos.startsWith('549') && digitos.length >= 13) {
    digitos = digitos.slice(3);
  } else if (digitos.startsWith('54') && digitos.length >= 12) {
    digitos = digitos.slice(2);
  }

  if (digitos.startsWith('0')) {
    digitos = digitos.slice(1);
  }

  if (digitos.startsWith('9') && digitos.length === 11) {
    digitos = digitos.slice(1);
  }

  if (digitos.startsWith('15') && digitos.length <= 10) {
    digitos = digitos.slice(2);
  } else if (digitos.length === 12) {
    const match11 = /^1115(\d{8})$/.exec(digitos);
    const match3 = /^(\d{3})15(\d{7})$/.exec(digitos);
    const match4 = /^(\d{4})15(\d{6})$/.exec(digitos);
    if (match11) {
      digitos = `11${match11[1]}`;
    } else if (match3) {
      digitos = `${match3[1]}${match3[2]}`;
    } else if (match4) {
      digitos = `${match4[1]}${match4[2]}`;
    }
  }

  return digitos;
}

/** Construye un enlace directo `https://wa.me/549...` para avisar a un cliente argentino. */
export function construirUrlWhatsappArgentina(
  celular: string | null | undefined,
  mensaje?: string,
): string | null {
  if (!celular) {
    return null;
  }
  const limpio = normalizarCelularArgentina(celular);
  if (limpio.length < 8) {
    return null;
  }
  const base = `https://wa.me/549${limpio}`;
  if (!mensaje || !mensaje.trim()) {
    return base;
  }
  return `${base}?text=${encodeURIComponent(mensaje.trim())}`;
}
