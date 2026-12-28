import type { EnvBindings } from '../types';

export type ProveedorEmail = 'resend' | 'console';

const RESEND_API_SINGLE_URL = 'https://api.resend.com/emails';
const RESEND_API_BATCH_URL = 'https://api.resend.com/emails/batch';
const RESEND_BATCH_MAX_ITEMS = 100;
const EMAIL_HTTP_TIMEOUT_MS = 5000;
const DEFAULT_FALLBACK_EMAIL_FROM = 'onboarding@resend.dev';

export interface MensajeCorreo {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Nombre comercial opcional del local para mostrar en la cabecera `From`. */
  fromName?: string | null;
  /** Dirección `Reply-To` opcional (ej. `correo_contacto` del negocio). */
  replyTo?: string | null;
  /** Enlace principal (ej. `/turno/{token}` o `/reservar`) para inspección en modo `console`. */
  enlaceAccion?: string | null;
}

export interface ResultadoEnvioCorreo {
  ok: boolean;
  proveedor: ProveedorEmail;
  id?: string | null;
  error?: string;
}

export interface ResultadoEnvioLoteCorreo {
  ok: boolean;
  proveedor: ProveedorEmail;
  enviados: number;
  ids: string[];
  error?: string;
}

export interface EmailRuntimeOptions {
  fetchFn?: typeof fetch;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}

export interface EmailProviderAdapter {
  readonly nombre: ProveedorEmail;
  enviarUno(mensaje: MensajeCorreo): Promise<ResultadoEnvioCorreo>;
  enviarLote(
    mensajes: readonly MensajeCorreo[],
  ): Promise<ResultadoEnvioLoteCorreo>;
}

export type EmailEnvConfig = Pick<
  EnvBindings,
  'EMAIL_PROVIDER' | 'RESEND_API_KEY' | 'EMAIL_FROM' | 'RESEND_FROM_EMAIL'
>;

export function resolverProveedorEmail(env: EmailEnvConfig): ProveedorEmail {
  const explicito = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (explicito === 'console') {
    return 'console';
  }
  if (explicito === 'resend') {
    return 'resend';
  }
  return env.RESEND_API_KEY?.trim() ? 'resend' : 'console';
}

export function formatearRemitenteEmail(
  emailFromRaw: string | undefined,
  fromName?: string | null,
): string {
  const base = emailFromRaw?.trim() || DEFAULT_FALLBACK_EMAIL_FROM;
  const nombreLimpio = fromName
    ?.replace(/["<>\\\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!nombreLimpio) {
    return base;
  }

  const matchAngulo = /<([^<>]+)>/.exec(base);
  const direccion = (matchAngulo ? matchAngulo[1] : base)?.trim();
  if (!direccion) {
    return base;
  }

  return `"${nombreLimpio}" <${direccion}>`;
}

function construirSignalTimeout(): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal) {
    return AbortSignal.timeout(EMAIL_HTTP_TIMEOUT_MS);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), EMAIL_HTTP_TIMEOUT_MS);
  return controller.signal;
}

function serializarPayloadResend(
  env: EmailEnvConfig,
  mensaje: MensajeCorreo,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    from: formatearRemitenteEmail(
      env.EMAIL_FROM || env.RESEND_FROM_EMAIL,
      mensaje.fromName,
    ),
    to: [mensaje.to.trim().toLowerCase()],
    subject: mensaje.subject,
    html: mensaje.html,
    text: mensaje.text,
  };

  const replyTo = mensaje.replyTo?.trim();
  if (replyTo) {
    payload.reply_to = replyTo;
  }

  return payload;
}

function crearConsoleEmailAdapter(
  logger: Pick<Console, 'info' | 'warn' | 'error'>,
): EmailProviderAdapter {
  return {
    nombre: 'console',
    async enviarUno(mensaje) {
      logger.info('[email:console] Correo simulado en entorno local:', {
        to: mensaje.to,
        subject: mensaje.subject,
        enlace: mensaje.enlaceAccion ?? null,
      });
      return { ok: true, proveedor: 'console', id: 'console-local' };
    },
    async enviarLote(mensajes) {
      const ids: string[] = [];
      mensajes.forEach((mensaje, index) => {
        logger.info(
          `[email:console] Correo en lote (${index + 1}/${mensajes.length}):`,
          {
            to: mensaje.to,
            subject: mensaje.subject,
            enlace: mensaje.enlaceAccion ?? null,
          },
        );
        ids.push(`console-batch-${index + 1}`);
      });
      return {
        ok: true,
        proveedor: 'console',
        enviados: mensajes.length,
        ids,
      };
    },
  };
}

function crearResendEmailAdapter(
  env: EmailEnvConfig,
  fetchFn: typeof fetch,
  logger: Pick<Console, 'info' | 'warn' | 'error'>,
): EmailProviderAdapter {
  const apiKey = env.RESEND_API_KEY?.trim() ?? '';

  return {
    nombre: 'resend',
    async enviarUno(mensaje) {
      if (!apiKey) {
        const msg = 'RESEND_API_KEY no está configurada para EMAIL_PROVIDER=resend.';
        logger.warn(`[email:resend] ${msg}`);
        return { ok: false, proveedor: 'resend', error: msg };
      }

      try {
        const response = await fetchFn(RESEND_API_SINGLE_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(serializarPayloadResend(env, mensaje)),
          signal: construirSignalTimeout(),
        });

        const data = (await response.json().catch(() => null)) as {
          id?: string;
          message?: string;
          name?: string;
        } | null;

        if (!response.ok) {
          const detalle =
            data?.message ?? data?.name ?? `HTTP ${response.status}`;
          logger.error(
            `[email:resend] Error al enviar correo a ${mensaje.to}: ${detalle}`,
          );
          return { ok: false, proveedor: 'resend', error: detalle };
        }

        return {
          ok: true,
          proveedor: 'resend',
          id: data?.id ?? null,
        };
      } catch (err) {
        const detalle =
          err instanceof Error ? err.message : 'Fallo de red al contactar Resend';
        logger.error(
          `[email:resend] Excepción controlada enviando correo a ${mensaje.to}: ${detalle}`,
        );
        return { ok: false, proveedor: 'resend', error: detalle };
      }
    },

    async enviarLote(mensajes) {
      if (mensajes.length === 0) {
        return { ok: true, proveedor: 'resend', enviados: 0, ids: [] };
      }
      if (!apiKey) {
        const msg = 'RESEND_API_KEY no está configurada para EMAIL_PROVIDER=resend.';
        logger.warn(`[email:resend] ${msg}`);
        return { ok: false, proveedor: 'resend', enviados: 0, ids: [], error: msg };
      }

      const idsAcumulados: string[] = [];
      let enviados = 0;
      const errores: string[] = [];

      for (let offset = 0; offset < mensajes.length; offset += RESEND_BATCH_MAX_ITEMS) {
        const tanda = mensajes.slice(offset, offset + RESEND_BATCH_MAX_ITEMS);
        const body = tanda.map((m) => serializarPayloadResend(env, m));

        try {
          const response = await fetchFn(RESEND_API_BATCH_URL, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
            signal: construirSignalTimeout(),
          });

          const raw = (await response.json().catch(() => null)) as {
            data?: Array<{ id?: string }>;
            message?: string;
            name?: string;
          } | null;

          if (!response.ok) {
            const detalle =
              raw?.message ?? raw?.name ?? `HTTP ${response.status}`;
            logger.error(
              `[email:resend] Error en envío por lote (${tanda.length} correos): ${detalle}`,
            );
            errores.push(detalle);
            continue;
          }

          enviados += tanda.length;
          for (const item of raw?.data ?? []) {
            if (item?.id) {
              idsAcumulados.push(item.id);
            }
          }
        } catch (err) {
          const detalle =
            err instanceof Error
              ? err.message
              : 'Fallo de red en envío por lote a Resend';
          logger.error(
            `[email:resend] Excepción controlada en envío por lote: ${detalle}`,
          );
          errores.push(detalle);
        }
      }

      return {
        ok: errores.length === 0,
        proveedor: 'resend',
        enviados,
        ids: idsAcumulados,
        ...(errores.length > 0 ? { error: errores.join('; ') } : {}),
      };
    },
  };
}

export function crearAdaptadorEmail(
  env: EmailEnvConfig,
  options: EmailRuntimeOptions = {},
): EmailProviderAdapter {
  const logger = options.logger ?? console;
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const proveedor = resolverProveedorEmail(env);

  switch (proveedor) {
    case 'console':
      return crearConsoleEmailAdapter(logger);
    case 'resend':
      return crearResendEmailAdapter(env, fetchFn, logger);
  }
}

/** Envía un correo transaccional individual sin propagar excepciones no controladas. */
export async function enviarCorreo(
  env: EmailEnvConfig,
  mensaje: MensajeCorreo,
  options: EmailRuntimeOptions = {},
): Promise<ResultadoEnvioCorreo> {
  const adapter = crearAdaptadorEmail(env, options);
  return adapter.enviarUno(mensaje);
}

/** Envía múltiples correos transaccionales en lote (`/emails/batch`) sin chocar con rate limits. */
export async function enviarCorreosEnLote(
  env: EmailEnvConfig,
  mensajes: readonly MensajeCorreo[],
  options: EmailRuntimeOptions = {},
): Promise<ResultadoEnvioLoteCorreo> {
  if (mensajes.length === 0) {
    return {
      ok: true,
      proveedor: resolverProveedorEmail(env),
      enviados: 0,
      ids: [],
    };
  }
  const adapter = crearAdaptadorEmail(env, options);
  return adapter.enviarLote(mensajes);
}
