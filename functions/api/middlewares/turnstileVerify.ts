import { createMiddleware } from 'hono/factory';
import type { ApiEnv } from '../types';
import { debeUsarCookieSecure } from '../utils/jwt';

const TURNSTILE_SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Clave secreta oficial de prueba de Cloudflare Turnstile (solo usada como fallback en dev local HTTP)
const CLOUDFLARE_TURNSTILE_DEV_TEST_SECRET = '1x0000000000000000000000000000000AA';

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

function resolverTurnstileSecret(req: Request, configuredSecret: string | undefined): string | null {
  const trimmed = configuredSecret?.trim();
  if (trimmed) {
    return trimmed;
  }

  // En desarrollo local por HTTP (localhost / 127.0.0.1 / *.turnero.local), permite
  // usar la clave oficial de test de Cloudflare si no se definió TURNSTILE_SECRET_KEY.
  // En HTTPS / producción falla cerrado si falta el secreto.
  const esHttpsOProduccion = debeUsarCookieSecure(req);
  if (!esHttpsOProduccion) {
    return CLOUDFLARE_TURNSTILE_DEV_TEST_SECRET;
  }

  return null;
}

async function extraerTokenTurnstile(c: Parameters<Parameters<typeof createMiddleware<ApiEnv>>[0]>[0]): Promise<{
  token: string | null;
  invalidJson: boolean;
}> {
  const headerToken =
    c.req.header('cf-turnstile-response')?.trim() ??
    c.req.header('x-turnstile-token')?.trim();

  if (headerToken) {
    return { token: headerToken, invalidJson: false };
  }

  const contentType = c.req.header('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return { token: null, invalidJson: false };
  }

  try {
    const body = (await c.req.json()) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return { token: null, invalidJson: false };
    }

    const rawToken = body.turnstileToken ?? body['cf-turnstile-response'];
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';

    return { token: token || null, invalidJson: false };
  } catch {
    return { token: null, invalidJson: true };
  }
}

/**
 * Middleware reutilizable de verificación anti-bots con Cloudflare Turnstile.
 * Valida el token recibido contra la API oficial `siteverify` de Cloudflare.
 */
export const turnstileVerify = createMiddleware<ApiEnv>(async (c, next) => {
  const secret = resolverTurnstileSecret(c.req.raw, c.env.TURNSTILE_SECRET_KEY);
  if (!secret) {
    return c.json(
      {
        ok: false,
        error: 'Configuración de seguridad anti-bots incompleta en el servidor.',
      },
      500,
    );
  }

  const { token, invalidJson } = await extraerTokenTurnstile(c);
  if (invalidJson) {
    return c.json(
      {
        ok: false,
        error: 'El cuerpo de la solicitud no es un JSON válido.',
      },
      400,
    );
  }

  if (!token) {
    return c.json(
      {
        ok: false,
        error: 'Completá la verificación anti-bots.',
      },
      400,
    );
  }

  const remoteIp = c.req.header('CF-Connecting-IP');
  const payload: Record<string, string> = {
    secret,
    response: token,
  };

  if (remoteIp) {
    payload.remoteip = remoteIp;
  }

  try {
    const verifyRes = await fetch(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!verifyRes.ok) {
      return c.json(
        {
          ok: false,
          error: 'No se pudo validar la verificación anti-bots. Intentá nuevamente.',
        },
        502,
      );
    }

    const result = (await verifyRes.json()) as TurnstileVerifyResponse;
    if (!result.success) {
      return c.json(
        {
          ok: false,
          error: 'Falló la verificación anti-bots. Recargá e intentá nuevamente.',
        },
        403,
      );
    }

    await next();
  } catch {
    return c.json(
      {
        ok: false,
        error: 'Error al conectar con el servicio de verificación anti-bots.',
      },
      502,
    );
  }
});
