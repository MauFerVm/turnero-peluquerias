import { Hono } from 'hono';
import { actualizarNegocioSchema } from '../../../shared/schemas/negocio';
import {
  actualizarConfiguracionNegocioAdmin,
  obtenerConfiguracionNegocioAdmin,
} from '../services/negocioAdminService';
import type { ApiEnv } from '../types';

export const adminNegocioRoutes = new Hono<ApiEnv>();

adminNegocioRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  try {
    const resultado = await obtenerConfiguracionNegocioAdmin(
      c.env,
      auth.negocioId,
    );
    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        negocio: resultado.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar los datos del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminNegocioRoutes.patch('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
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

  const parsed = actualizarNegocioSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? 'Datos del local inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await actualizarConfiguracionNegocioAdmin(
      c.env,
      auth.negocioId,
      parsed.data,
    );
    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        negocio: resultado.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al actualizar los datos del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});
