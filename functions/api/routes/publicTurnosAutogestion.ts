import { type Context, Hono } from 'hono';
import {
  reprogramarTurnoPublicoSchema,
  tokenAutogestionParamSchema,
} from '../../../shared/schemas/turnosAutogestion';
import {
  cancelarTurnoAutogestion,
  consultarTurnoAutogestion,
} from '../services/turnosAutogestionService';
import {
  AutogestionRestriccionError,
  NegocioNoActivoError,
  TokenInvalidoOExpiradoError,
} from '../services/turnosAutogestionReglas';
import { reprogramarTurnoAutogestion } from '../services/turnosReprogramacionService';
import {
  ReservaConflictoHorarioError,
  ReservaNoEncontradaError,
  ReservaValidacionNegocioError,
} from '../services/turnosPublicosService';
import type { ApiEnv } from '../types';
import { extraerOrigenPeticion } from '../utils/emailTemplates';

/**
 * Autogestión por token (`/api/public/turnos/:token`). Se monta DESPUÉS de
 * `app.use('/public/turnos/*', tenantResolver, tenantStatusGuard)` en `[[route]].ts`.
 */
export const publicTurnosAutogestionRoutes = new Hono<ApiEnv>();

function responderErrorAutogestion(c: Context<ApiEnv>, err: unknown) {
  if (err instanceof TokenInvalidoOExpiradoError) {
    return c.json({ ok: false, codigo: err.codigo, error: err.message }, err.status);
  }
  if (err instanceof NegocioNoActivoError) {
    return c.json(
      { ok: false, suspendido: true, codigo: err.codigo, error: err.message },
      err.codigo === 'SITIO_SUSPENDIDO' ? 503 : 403,
    );
  }
  if (err instanceof AutogestionRestriccionError) {
    return c.json({ ok: false, codigo: err.codigo, error: err.message }, 422);
  }
  if (err instanceof ReservaConflictoHorarioError) {
    return c.json({ ok: false, codigo: err.codigo, error: err.message }, 409);
  }
  if (err instanceof ReservaNoEncontradaError) {
    return c.json({ ok: false, error: err.message }, 404);
  }
  if (err instanceof ReservaValidacionNegocioError) {
    return c.json({ ok: false, codigo: err.codigo, error: err.message }, 422);
  }
  const message =
    err instanceof Error ? err.message : 'Error interno al gestionar el turno.';
  return c.json({ ok: false, error: message }, 500);
}

function leerTokenOResponder(c: Context<ApiEnv>): string | Response {
  const parsed = tokenAutogestionParamSchema.safeParse({
    token: c.req.param('token'),
  });
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        codigo: 'TOKEN_INVALIDO_O_EXPIRADO',
        error: 'El enlace de tu turno no es válido o ya no está vigente.',
      },
      404,
    );
  }
  return parsed.data.token;
}

publicTurnosAutogestionRoutes.get('/:token', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }
  const token = leerTokenOResponder(c);
  if (typeof token !== 'string') return token;

  try {
    const data = await consultarTurnoAutogestion(c.env, tenant, token);
    return c.json({ ok: true, ...data }, 200);
  } catch (err) {
    return responderErrorAutogestion(c, err);
  }
});

publicTurnosAutogestionRoutes.post('/:token/cancelar', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }
  const token = leerTokenOResponder(c);
  if (typeof token !== 'string') return token;

  try {
    const data = await cancelarTurnoAutogestion(c.env, tenant, token);
    return c.json({ ok: true, ...data }, 200);
  } catch (err) {
    return responderErrorAutogestion(c, err);
  }
});

publicTurnosAutogestionRoutes.post('/:token/reprogramar', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }
  const token = leerTokenOResponder(c);
  if (typeof token !== 'string') return token;

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json(
      { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
      400,
    );
  }

  const parsed = reprogramarTurnoPublicoSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ??
          'Los datos de la reprogramación no son válidos.',
      },
      400,
    );
  }

  try {
    const data = await reprogramarTurnoAutogestion(
      c.env,
      tenant,
      token,
      parsed.data,
      { origin: extraerOrigenPeticion(c.req.url) },
    );
    return c.json({ ok: true, ...data }, 200);
  } catch (err) {
    return responderErrorAutogestion(c, err);
  }
});
