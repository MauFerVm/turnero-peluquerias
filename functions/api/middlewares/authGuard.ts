import { createMiddleware } from 'hono/factory';
import { obtenerSesionUsuarioNegocio } from '../services/authService';
import type { ApiEnv } from '../types';
import { clearSessionCookie, getSessionCookie } from '../utils/jwt';
import {
  esEstadoSuscripcionBloqueado,
  MENSAJE_SITIO_SUSPENDIDO,
} from './tenantStatusGuard';

/**
 * Middleware de autenticación en servidor para rutas privadas del negocio.
 * - Exige que `tenantResolver` haya resuelto `tenant` y aplica defensa en profundidad
 *   verificando también `esEstadoSuscripcionBloqueado` (`tenantStatusGuard`).
 * - Extrae `negocioId` y `rol` exclusivamente del JWT verificado en cookie `HttpOnly`
 *   y los contrasta contra la base de datos y el `Host` actual.
 */
export const authGuard = createMiddleware<ApiEnv>(async (c, next) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json(
      {
        ok: false,
        error: 'Negocio no resuelto.',
      },
      404,
    );
  }

  if (esEstadoSuscripcionBloqueado(tenant.estado_suscripcion)) {
    return c.json(
      {
        ok: false,
        suspendido: true,
        codigo: 'SITIO_SUSPENDIDO',
        error: MENSAJE_SITIO_SUSPENDIDO,
      },
      503,
    );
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

    c.set('auth', {
      usuarioId: result.data.usuario.id,
      negocioId: result.data.negocioId,
      rol: result.data.usuario.rol,
      esPeluquero: result.data.usuario.es_peluquero,
      usuario: result.data.usuario,
    });

    await next();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al verificar la sesión.';
    return c.json({ ok: false, error: message }, 500);
  }
});
