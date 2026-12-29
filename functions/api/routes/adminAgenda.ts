import { Hono } from 'hono';
import { consultarAgendaAdminQuerySchema } from '../../../shared/schemas/agenda';
import {
  AgendaNoEncontradoError,
  obtenerAgendaAdmin,
} from '../services/agendaAdminService';
import type { ApiEnv } from '../types';

export const adminAgendaRoutes = new Hono<ApiEnv>();

adminAgendaRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const queryParsed = consultarAgendaAdminQuerySchema.safeParse({
    vista: c.req.query('vista'),
    fecha: c.req.query('fecha'),
    peluquero_id: c.req.query('peluquero_id'),
  });

  if (!queryParsed.success) {
    const firstIssue =
      queryParsed.error.issues[0]?.message ??
      'Parámetros de consulta de agenda inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  const tenant = c.get('tenant');
  const nombreComercial = tenant?.nombre_comercial ?? 'la peluquería';

  try {
    const agenda = await obtenerAgendaAdmin(
      c.env,
      auth,
      nombreComercial,
      queryParsed.data,
    );
    return c.json({ ok: true, agenda }, 200);
  } catch (err) {
    if (err instanceof AgendaNoEncontradoError) {
      return c.json({ ok: false, error: err.message }, 404);
    }

    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar la agenda del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});
