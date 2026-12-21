import { Hono } from 'hono';
import {
  actualizarMiembroEquipoSchema,
  asignarServiciosMiembroSchema,
  crearPeluqueroSchema,
  miembroIdParamSchema,
} from '../../../shared/schemas/equipo';
import {
  asignarServiciosMiembroNegocio,
  crearPeluqueroEquipoNegocio,
  editarMiembroEquipoNegocio,
  eliminarMiembroEquipoNegocio,
  obtenerEquipoYCatalogoNegocio,
} from '../services/equipoService';
import type { ApiEnv } from '../types';

export const adminEquipoRoutes = new Hono<ApiEnv>();

adminEquipoRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  try {
    const data = await obtenerEquipoYCatalogoNegocio(c.env, auth.negocioId);
    return c.json(
      {
        ok: true,
        miembros: data.miembros,
        servicios_catalogo: data.servicios_catalogo,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al listar el equipo.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminEquipoRoutes.post('/', async (c) => {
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

  const parsed = crearPeluqueroSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? 'Datos del integrante inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await crearPeluqueroEquipoNegocio(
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
        miembro: resultado.data,
      },
      201,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al crear el peluquero.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminEquipoRoutes.patch('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = miembroIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ??
          'Identificador de integrante inválido.',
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

  const bodyParsed = actualizarMiembroEquipoSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    const firstIssue =
      bodyParsed.error.issues[0]?.message ??
      'Datos de actualización inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await editarMiembroEquipoNegocio(
      c.env,
      auth,
      paramParsed.data.id,
      bodyParsed.data,
    );

    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        miembro: resultado.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al actualizar el integrante.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminEquipoRoutes.put('/:id/servicios', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = miembroIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ??
          'Identificador de integrante inválido.',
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

  const bodyParsed = asignarServiciosMiembroSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    const firstIssue =
      bodyParsed.error.issues[0]?.message ??
      'Listado de servicios inválido.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const resultado = await asignarServiciosMiembroNegocio(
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
        miembro: resultado.data,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al guardar las especialidades.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminEquipoRoutes.delete('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = miembroIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ??
          'Identificador de integrante inválido.',
      },
      400,
    );
  }

  try {
    const resultado = await eliminarMiembroEquipoNegocio(
      c.env,
      auth,
      paramParsed.data.id,
    );

    if (!resultado.ok) {
      return c.json({ ok: false, error: resultado.error }, resultado.status);
    }

    return c.json(
      {
        ok: true,
        mensaje: 'Peluquero eliminado correctamente.',
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al eliminar el peluquero.';
    return c.json({ ok: false, error: message }, 500);
  }
});
