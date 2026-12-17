import { createMiddleware } from 'hono/factory';
import { buscarNegocioPorHost } from '../repositories/negociosRepository';
import type { ApiEnv } from '../types';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const DEV_DEFAULT_SUBDOMINIO = 'demo.turnero.local';

function extraerHostSinPuerto(rawHost: string | undefined | null): string {
  if (!rawHost) {
    return '';
  }

  // Si hay múltiples valores separados por coma (proxies encadenados), tomar el primero
  const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';

  // Quitar puerto (ej. localhost:5173 -> localhost, demo.turnero.local:8788 -> demo.turnero.local)
  return first.replace(/:\d+$/, '');
}

/**
 * Resuelve el negocio (tenant) exclusivamente desde el header HTTP `Host`
 * (nunca confiando en un `negocio_id` enviado desde el navegador).
 *
 * En desarrollo local (`localhost:5173`, `localhost:8788`, `127.0.0.1`), intenta
 * primero coincidencia por ese host y, si no existe, mapea al subdominio de prueba
 * de Peluquería Demo (`demo.turnero.local`).
 */
export const tenantResolver = createMiddleware<ApiEnv>(async (c, next) => {
  const rawHost = c.req.header('x-forwarded-host') ?? c.req.header('host');
  const hostSinPuerto = extraerHostSinPuerto(rawHost);

  if (!hostSinPuerto) {
    return c.json(
      {
        ok: false,
        error: 'No se pudo determinar el host de la solicitud.',
      },
      400,
    );
  }

  try {
    let negocio = await buscarNegocioPorHost(c.env, hostSinPuerto);

    // Soporte para entorno de desarrollo local (localhost / 127.0.0.1)
    if (!negocio && LOCAL_HOSTS.has(hostSinPuerto)) {
      negocio = await buscarNegocioPorHost(c.env, DEV_DEFAULT_SUBDOMINIO);
    }

    if (!negocio) {
      return c.json(
        {
          ok: false,
          error: 'Negocio no encontrado para este dominio.',
        },
        404,
      );
    }

    c.set('tenant', negocio);
    c.set('resolvedHost', hostSinPuerto);

    await next();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al resolver el negocio.';

    return c.json(
      {
        ok: false,
        error: message,
      },
      500,
    );
  }
});
