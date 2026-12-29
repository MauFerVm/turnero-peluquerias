import { Hono } from 'hono';
import { consultarDisponibilidadPublicaQuerySchema } from '../../../shared/schemas/disponibilidad';
import {
  DisponibilidadNoEncontradoError,
  DisponibilidadValidacionError,
  obtenerDisponibilidadPublica,
} from '../services/disponibilidadPublicaService';
import type { ApiEnv } from '../types';

export const publicDisponibilidadRoutes = new Hono<ApiEnv>();

publicDisponibilidadRoutes.get('/', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
  }

  const queryParsed = consultarDisponibilidadPublicaQuerySchema.safeParse({
    fecha: c.req.query('fecha'),
    servicio_id: c.req.query('servicio_id'),
    peluquero_id: c.req.query('peluquero_id'),
    excluir_token: c.req.query('excluir_token'),
  });

  if (!queryParsed.success) {
    const firstIssue =
      queryParsed.error.issues[0]?.message ??
      'Parámetros de consulta de disponibilidad inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const disponibilidad = await obtenerDisponibilidadPublica(
      c.env,
      tenant.id,
      queryParsed.data,
    );
    return c.json({ ok: true, disponibilidad }, 200);
  } catch (err) {
    if (err instanceof DisponibilidadNoEncontradoError) {
      return c.json({ ok: false, error: err.message }, 404);
    }
    if (err instanceof DisponibilidadValidacionError) {
      return c.json({ ok: false, error: err.message }, 422);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al calcular la disponibilidad.';
    return c.json({ ok: false, error: message }, 500);
  }
});
