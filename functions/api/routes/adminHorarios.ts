import { Hono } from 'hono';
import { guardarHorariosSemanaSchema } from '../../../shared/schemas/horarios';
import {
  guardarHorariosNegocioAdmin,
  obtenerHorariosNegocioAdmin,
} from '../services/horariosService';
import type { ApiEnv } from '../types';

export const adminHorariosRoutes = new Hono<ApiEnv>();

adminHorariosRoutes.get('/negocio', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  try {
    const data = await obtenerHorariosNegocioAdmin(c.env, auth.negocioId);
    return c.json(
      {
        ok: true,
        horarios: data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar los horarios del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminHorariosRoutes.put('/negocio', async (c) => {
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

  const parsed = guardarHorariosSemanaSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? 'Esquema de horarios inválido.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const data = await guardarHorariosNegocioAdmin(
      c.env,
      auth.negocioId,
      parsed.data,
    );
    return c.json(
      {
        ok: true,
        horarios: data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al guardar los horarios del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});
