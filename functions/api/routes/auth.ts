import { Hono } from 'hono';
import { loginRequestSchema } from '../../../shared/schemas/auth';
import { turnstileVerify } from '../middlewares/turnstileVerify';
import {
  autenticarUsuarioNegocio,
  obtenerSesionUsuarioNegocio,
} from '../services/authService';
import type { ApiEnv } from '../types';
import {
  clearSessionCookie,
  getSessionCookie,
  setSessionCookie,
} from '../utils/jwt';

export const authRoutes = new Hono<ApiEnv>();

authRoutes.post('/login', turnstileVerify, async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json(
      { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
      400,
    );
  }

  const parsed = loginRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Datos de ingreso inválidos.';
    return c.json(
      {
        ok: false,
        error: firstIssue,
      },
      400,
    );
  }

  try {
    const result = await autenticarUsuarioNegocio(c.env, tenant, parsed.data);
    if (!result.ok) {
      return c.json(
        {
          ok: false,
          error: result.error,
        },
        result.status,
      );
    }

    setSessionCookie(c, result.data.token);

    return c.json(
      {
        ok: true,
        usuario: result.data.usuario,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al procesar el inicio de sesión.';
    return c.json({ ok: false, error: message }, 500);
  }
});

authRoutes.post('/logout', (c) => {
  clearSessionCookie(c);

  return c.json(
    {
      ok: true,
      mensaje: 'Sesión cerrada correctamente.',
    },
    200,
  );
});

authRoutes.get('/me', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }

  try {
    const sessionToken = getSessionCookie(c);
    const result = await obtenerSesionUsuarioNegocio(c.env, tenant, sessionToken);

    if (!result.ok) {
      if (result.clearCookie) {
        clearSessionCookie(c);
      }

      return c.json(
        {
          ok: false,
          error: result.error,
        },
        result.status,
      );
    }

    return c.json(
      {
        ok: true,
        usuario: result.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al verificar la sesión.';
    return c.json({ ok: false, error: message }, 500);
  }
});
