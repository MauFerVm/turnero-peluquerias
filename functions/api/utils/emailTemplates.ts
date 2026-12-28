import type { TurnoComprometidoItem } from '../../../shared/schemas/excepciones';
import type { MensajeCorreo } from './email';
import {
  construirUrlWhatsappArgentina,
  formatearFechaArgentina,
} from './timezone';

/** Extrae el `origin` (`protocol//host`) real de la petición HTTP sin barra final. */
export function extraerOrigenPeticion(requestUrl: string): string {
  const parsed = new URL(requestUrl);
  return parsed.origin.replace(/\/+$/, '');
}

export function escapeHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatearPrecioArsEmail(monto: number): string {
  const esEntero = Number.isInteger(monto);
  const abs = Math.abs(monto);
  const [enteroStr, decStr] = (
    esEntero ? String(Math.trunc(abs)) : abs.toFixed(2)
  ).split('.');
  const conPuntos = (enteroStr ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const signo = monto < 0 ? '-' : '';
  return decStr ? `${signo}$ ${conPuntos},${decStr}` : `${signo}$ ${conPuntos}`;
}

function envolverLayoutHtml(params: {
  tituloCabecera: string;
  subtituloNegocio: string;
  cuerpoHtml: string;
  pieTexto: string;
}): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.tituloCabecera)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e7e5e4;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:22px 24px;background-color:#18181b;color:#fafaf9;">
        <div style="font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#d6d3d1;">${escapeHtml(params.subtituloNegocio)}</div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#ffffff;">${escapeHtml(params.tituloCabecera)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:14px;line-height:1.6;color:#27272a;">
        ${params.cuerpoHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background-color:#fafaf9;border-top:1px solid #e7e5e4;font-size:12px;line-height:1.5;color:#71717a;">
        ${escapeHtml(params.pieTexto)}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface PlantillaConfirmacionTurnoParams {
  origin: string;
  esReprogramacion?: boolean;
  nombreNegocio: string;
  direccionNegocio?: string | null;
  replyToCorreo?: string | null;
  margenCancelacionHoras: number;
  destinatarioCorreo: string;
  nombreCliente: string;
  servicioNombre: string;
  duracionMinutos: number;
  profesionalNombre: string;
  /** Fecha en `America/Argentina/Cordoba` (`YYYY-MM-DD`). */
  fecha: string;
  /** Hora de inicio en Córdoba (`HH:mm`). */
  horaInicio: string;
  /** Hora de fin en Córdoba (`HH:mm`). */
  horaFin: string;
  precioHistorico: number;
  tokenAutogestion: string;
}

/**
 * Plantilla A — Confirmación o reprogramación de turno con enlace dinámico `${origin}/turno/${token}`.
 */
export function construirCorreoConfirmacionTurno(
  params: PlantillaConfirmacionTurnoParams,
): MensajeCorreo {
  const originLimpio = params.origin.trim().replace(/\/+$/, '');
  const urlAutogestion = `${originLimpio}/turno/${encodeURIComponent(params.tokenAutogestion)}`;
  const fechaLegible = formatearFechaArgentina(params.fecha);
  const precioTexto = formatearPrecioArsEmail(params.precioHistorico);
  const esReprog = Boolean(params.esReprogramacion);

  const subject = esReprog
    ? `Turno reprogramado en ${params.nombreNegocio} — ${fechaLegible} ${params.horaInicio} hs`
    : `Turno confirmado en ${params.nombreNegocio} — ${fechaLegible} ${params.horaInicio} hs`;

  const tituloCabecera = esReprog
    ? '¡Tu turno fue reprogramado!'
    : '¡Tu turno está confirmado!';

  const saludoIntro = esReprog
    ? `Hola ${params.nombreCliente}, actualizamos los datos de tu reserva en ${params.nombreNegocio}.`
    : `Hola ${params.nombreCliente}, registramos tu reserva en ${params.nombreNegocio}.`;

  const avisoCancelacion =
    params.margenCancelacionHoras > 0
      ? `¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno hasta ${params.margenCancelacionHoras} h antes del horario reservado.`
      : '¿Te surgió un imprevisto? Podés consultar, reprogramar o cancelar tu turno desde tu enlace personal.';

  const direccionTrim = params.direccionNegocio?.trim() || null;
  const filaDireccionHtml = direccionTrim
    ? `<tr><td style="padding:6px 0;color:#71717a;">Dirección</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(direccionTrim)}</td></tr>`
    : '';

  const cuerpoHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(saludoIntro)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:14px 16px;font-size:14px;">
      <tr><td style="padding:6px 0;color:#71717a;">Servicio</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(params.servicioNombre)} (${params.duracionMinutos} min)</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Profesional</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(params.profesionalNombre)}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Fecha y horario</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(fechaLegible)} · ${escapeHtml(params.horaInicio)} a ${escapeHtml(params.horaFin)} hs</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Precio congelado</td><td style="padding:6px 0;font-weight:700;text-align:right;">${escapeHtml(precioTexto)}</td></tr>
      ${filaDireccionHtml}
    </table>
    <div style="margin:22px 0;text-align:center;">
      <a href="${escapeHtml(urlAutogestion)}" style="display:inline-block;padding:12px 22px;background-color:#18181b;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">Gestionar o cancelar mi turno</a>
    </div>
    <p style="margin:0 0 10px;font-size:13px;color:#52525b;">${escapeHtml(avisoCancelacion)}</p>
    <p style="margin:0;font-size:12px;color:#71717a;word-break:break-all;">Si el botón no abre, copiá y pegá este enlace en tu navegador:<br /><a href="${escapeHtml(urlAutogestion)}" style="color:#18181b;">${escapeHtml(urlAutogestion)}</a></p>
  `;

  const lineasTexto = [
    tituloCabecera,
    '',
    saludoIntro,
    '',
    `- Negocio: ${params.nombreNegocio}`,
    `- Servicio: ${params.servicioNombre} (${params.duracionMinutos} min)`,
    `- Profesional: ${params.profesionalNombre}`,
    `- Fecha y horario (Hora Argentina): ${fechaLegible} de ${params.horaInicio} a ${params.horaFin} hs`,
    `- Precio congelado: ${precioTexto}`,
    ...(direccionTrim ? [`- Dirección: ${direccionTrim}`] : []),
    '',
    avisoCancelacion,
    `Gestioná tu turno acá: ${urlAutogestion}`,
  ];

  return {
    to: params.destinatarioCorreo.trim().toLowerCase(),
    subject,
    fromName: params.nombreNegocio,
    replyTo: params.replyToCorreo ?? null,
    enlaceAccion: urlAutogestion,
    html: envolverLayoutHtml({
      tituloCabecera,
      subtituloNegocio: params.nombreNegocio,
      cuerpoHtml,
      pieTexto: `Este correo fue enviado automáticamente por el sistema de turnos de ${params.nombreNegocio}. Horarios expresados en Hora Argentina (UTC-3).`,
    }),
    text: lineasTexto.join('\n'),
  };
}

/**
 * Parámetros de Plantilla B. Intencionalmente NO admite `motivo` para garantizar
 * por tipado que el motivo interno de una excepción jamás se filtre al cliente.
 */
export interface PlantillaCancelacionExcepcionParams {
  origin: string;
  nombreNegocio: string;
  whatsappNegocio?: string | null;
  replyToCorreo?: string | null;
  destinatarioCorreo: string;
  nombreCliente: string;
  servicioNombre: string;
  profesionalNombre: string;
  /** Fecha en `America/Argentina/Cordoba` (`YYYY-MM-DD`). */
  fecha: string;
  /** Hora de inicio en Córdoba (`HH:mm`). */
  horaInicio: string;
  /** Hora de fin en Córdoba (`HH:mm`). */
  horaFin: string;
}

/**
 * Plantilla B — Aviso cordial de cancelación por cambio de horario/excepción del local o profesional,
 * sin exponer jamás el motivo interno y ofreciendo enlace a `${origin}/reservar` y WhatsApp opcional.
 */
export function construirCorreoCancelacionPorExcepcion(
  params: PlantillaCancelacionExcepcionParams,
): MensajeCorreo {
  const originLimpio = params.origin.trim().replace(/\/+$/, '');
  const urlReservar = `${originLimpio}/reservar`;
  const fechaLegible = formatearFechaArgentina(params.fecha);
  const urlWhatsapp = construirUrlWhatsappArgentina(
    params.whatsappNegocio,
    `Hola, recibí el aviso de cancelación de mi turno del ${fechaLegible} a las ${params.horaInicio} hs en ${params.nombreNegocio} y quería consultar por otro horario.`,
  );

  const subject = `Aviso sobre tu turno en ${params.nombreNegocio} — ${fechaLegible} ${params.horaInicio} hs`;
  const tituloCabecera = 'Tu turno debió ser cancelado';

  const mensajeCordial = `Hola ${params.nombreCliente}, te escribimos de ${params.nombreNegocio} para avisarte que debimos cancelar tu turno debido a una modificación en nuestra agenda de atención. Te pedimos disculpas por las molestias ocasionadas.`;

  const botonWhatsappHtml = urlWhatsapp
    ? `<div style="margin-top:10px;"><a href="${escapeHtml(urlWhatsapp)}" style="display:inline-block;padding:10px 18px;background-color:#ffffff;color:#18181b;border:1px solid #d6d3d1;text-decoration:none;font-weight:600;font-size:13px;border-radius:10px;">Consultar por WhatsApp</a></div>`
    : '';

  const cuerpoHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(mensajeCordial)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:14px 16px;font-size:14px;">
      <tr><td style="padding:6px 0;color:#71717a;">Servicio</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(params.servicioNombre)}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Profesional</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(params.profesionalNombre)}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Turno cancelado</td><td style="padding:6px 0;font-weight:600;text-align:right;">${escapeHtml(fechaLegible)} · ${escapeHtml(params.horaInicio)} a ${escapeHtml(params.horaFin)} hs</td></tr>
    </table>
    <div style="margin:22px 0;text-align:center;">
      <a href="${escapeHtml(urlReservar)}" style="display:inline-block;padding:12px 22px;background-color:#18181b;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">Elegir un nuevo turno</a>
      ${botonWhatsappHtml}
    </div>
    <p style="margin:0;font-size:12px;color:#71717a;word-break:break-all;">Enlace directo para reservar nuevamente:<br /><a href="${escapeHtml(urlReservar)}" style="color:#18181b;">${escapeHtml(urlReservar)}</a></p>
  `;

  const lineasTexto = [
    tituloCabecera,
    '',
    mensajeCordial,
    '',
    `- Negocio: ${params.nombreNegocio}`,
    `- Servicio: ${params.servicioNombre}`,
    `- Profesional: ${params.profesionalNombre}`,
    `- Turno cancelado: ${fechaLegible} de ${params.horaInicio} a ${params.horaFin} hs (Hora Argentina)`,
    '',
    `Podés elegir un nuevo turno online en: ${urlReservar}`,
    ...(urlWhatsapp ? [`O escribirnos por WhatsApp: ${urlWhatsapp}`] : []),
  ];

  return {
    to: params.destinatarioCorreo.trim().toLowerCase(),
    subject,
    fromName: params.nombreNegocio,
    replyTo: params.replyToCorreo ?? null,
    enlaceAccion: urlReservar,
    html: envolverLayoutHtml({
      tituloCabecera,
      subtituloNegocio: params.nombreNegocio,
      cuerpoHtml,
      pieTexto: `Notificación automática de ${params.nombreNegocio}.`,
    }),
    text: lineasTexto.join('\n'),
  };
}

/**
 * Construye los mensajes de Plantilla B para todos los turnos cancelados que posean
 * un cliente con correo registrado, sin recibir ni propagar jamás el `motivo` interno.
 */
export function construirCorreosLoteCancelacionTurnos(params: {
  origin: string;
  nombreNegocio: string;
  whatsappNegocio?: string | null;
  replyToCorreo?: string | null;
  turnosCancelados: readonly TurnoComprometidoItem[];
}): MensajeCorreo[] {
  const mensajes: MensajeCorreo[] = [];

  for (const turno of params.turnosCancelados) {
    const correo = turno.cliente?.correo?.trim();
    if (!turno.cliente || !correo) {
      continue;
    }

    const nombreCliente =
      `${turno.cliente.nombre} ${turno.cliente.apellido}`.trim() || 'Cliente';
    const profesionalNombre =
      `${turno.peluquero.nombre} ${turno.peluquero.apellido}`.trim();

    mensajes.push(
      construirCorreoCancelacionPorExcepcion({
        origin: params.origin,
        nombreNegocio: params.nombreNegocio,
        whatsappNegocio: params.whatsappNegocio ?? null,
        replyToCorreo: params.replyToCorreo ?? null,
        destinatarioCorreo: correo,
        nombreCliente,
        servicioNombre: turno.servicio.nombre,
        profesionalNombre,
        fecha: turno.fecha_cordoba,
        horaInicio: turno.hora_inicio_cordoba,
        horaFin: turno.hora_fin_cordoba,
      }),
    );
  }

  return mensajes;
}
