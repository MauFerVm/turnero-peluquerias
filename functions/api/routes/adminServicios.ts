import { Hono } from 'hono';
import {
  actualizarServicioSchema,
  crearServicioSchema,
  servicioIdParamSchema,
} from '../../../shared/schemas/servicios';
import {
  actualizarServicioNegocio,
  crearServicioNegocio,
  eliminarServicioNegocio,
  obtenerServiciosNegocio,
} from '../services/serviciosService';
import type { ApiEnv } from '../types';

export const adminServiciosRoutes = new Hono<ApiEnv>();

adminServiciosRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  try {
    const servicios = await obtenerServiciosNegocio(c.env, auth.negocioId);
    return c.json(
      {
        ok: true,
        servicios,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al listar los servicios.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminServiciosRoutes.post('/', async (c) => {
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

  const parsed = crearServicioSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? 'Datos del servicio inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await crearServicioNegocio(
      c.env,
      auth.negocioId,
      parsed.data,
    );

    return c.json(
      {
        ok: true,
        servicio: resultado.servicio,
        vinculado_automaticamente: resultado.vinculadoAutomaticamente,
      },
      201,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al crear el servicio.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminServiciosRoutes.patch('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = servicioIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error: paramParsed.error.issues[0]?.message ?? 'ID de servicio inválido.',
      },
      400,
    );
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

  const bodyParsed = actualizarServicioSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    const firstIssue =
      bodyParsed.error.issues[0]?.message ?? 'Datos de actualización inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await actualizarServicioNegocio(
      c.env,
      auth.negocioId,
      paramParsed.data.id,
      bodyParsed.data,
    );

    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        servicio: resultado.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al actualizar el servicio.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminServiciosRoutes.delete('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = servicioIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error: paramParsed.error.issues[0]?.message ?? 'ID de servicio inválido.',
      },
      400,
    );
  }

  try {
    const resultado = await eliminarServicioNegocio(
      c.env,
      auth.negocioId,
      paramParsed.data.id,
    );

    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        mensaje: 'Servicio eliminado correctamente.',
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al eliminar el servicio.';
    return c.json({ ok: false, error: message }, 500);
  }
});
