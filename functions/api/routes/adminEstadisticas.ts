import { Hono } from 'hono';
import { consultarEstadisticasAdminQuerySchema } from '../../../shared/schemas/estadisticas';
import { obtenerEstadisticasAdmin } from '../services/estadisticasService';
import type { ApiEnv } from '../types';

export const adminEstadisticasRoutes = new Hono<ApiEnv>();

adminEstadisticasRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const queryParsed = consultarEstadisticasAdminQuerySchema.safeParse({
    fecha: c.req.query('fecha'),
    mes: c.req.query('mes'),
  });

  if (!queryParsed.success) {
    const firstIssue =
      queryParsed.error.issues[0]?.message ??
      'Parámetros de consulta de estadísticas inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const estadisticas = await obtenerEstadisticasAdmin(
      c.env,
      auth,
      queryParsed.data,
    );
    return c.json({ ok: true, estadisticas }, 200);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar las estadísticas y caja.';
    return c.json({ ok: false, error: message }, 500);
  }
});
