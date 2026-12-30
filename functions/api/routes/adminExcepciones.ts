import { Hono } from 'hono';
import {
  type ConflictoTurnosComprometidosResponse,
  crearExcepcionAgendaSchema,
  excepcionIdParamSchema,
  listarExcepcionesQuerySchema,
} from '../../../shared/schemas/excepciones';
import {
  crearExcepcionAdmin,
  ExcepcionNoEncontradaError,
  ExcepcionPermisoDenegadoError,
  ExcepcionValidacionNegocioError,
  eliminarExcepcionAdmin,
  listarExcepcionesAdmin,
  TurnosComprometidosError,
} from '../services/excepcionesService';
import type { ApiEnv } from '../types';
import { extraerOrigenPeticion } from '../utils/emailTemplates';

export const adminExcepcionesRoutes = new Hono<ApiEnv>();

adminExcepcionesRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const queryParsed = listarExcepcionesQuerySchema.safeParse({
    peluquero_id: c.req.query('peluquero_id'),
    incluir_pasadas: c.req.query('incluir_pasadas'),
  });

  if (!queryParsed.success) {
    const firstIssue =
      queryParsed.error.issues[0]?.message ?? 'Parámetros de filtrado inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const data = await listarExcepcionesAdmin(c.env, auth, queryParsed.data);
    return c.json({ ok: true, ...data }, 200);
  } catch (err) {
    if (err instanceof ExcepcionPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar las excepciones de agenda.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminExcepcionesRoutes.post('/', async (c) => {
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

  // Si un peluquero omite el campo `peluquero_id` en el JSON, se aplica por defecto su propia sesión;
  // si envía explícitamente `null`, `""` (cierre global) u otro UUID ajeno, el servicio rechazará con 403.
  const bodyNormalizado =
    auth.rol !== 'admin' &&
    typeof rawBody === 'object' &&
    rawBody !== null &&
    !('peluquero_id' in rawBody)
      ? { ...rawBody, peluquero_id: auth.usuarioId }
      : rawBody;

  const bodyParsed = crearExcepcionAgendaSchema.safeParse(bodyNormalizado);
  if (!bodyParsed.success) {
    const firstIssue =
      bodyParsed.error.issues[0]?.message ?? 'Datos de la excepción inválidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  const tenant = c.get('tenant');
  const nombreComercial = tenant?.nombre_comercial ?? 'la peluquería';

  try {
    const origin = extraerOrigenPeticion(c.req.url);
    const resultado = await crearExcepcionAdmin(
      c.env,
      auth,
      nombreComercial,
      bodyParsed.data,
      {
        origin,
        whatsappNegocio: tenant?.whatsapp ?? null,
        replyToCorreo: tenant?.correo_contacto ?? null,
      },
    );
    return c.json({ ok: true, ...resultado }, 201);
  } catch (err) {
    if (err instanceof TurnosComprometidosError) {
      const payload: ConflictoTurnosComprometidosResponse = {
        ok: false,
        requiere_confirmacion: true,
        codigo: 'TURNOS_COMPROMETIDOS',
        error: err.message,
        cantidad_turnos_comprometidos: err.turnos.length,
        turnos_comprometidos: err.turnos,
      };
      return c.json(payload, 409);
    }
    if (err instanceof ExcepcionPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    if (err instanceof ExcepcionNoEncontradaError) {
      return c.json({ ok: false, error: err.message }, 404);
    }
    if (err instanceof ExcepcionValidacionNegocioError) {
      return c.json({ ok: false, error: err.message }, 422);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al crear la excepción de agenda.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminExcepcionesRoutes.delete('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = excepcionIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    const firstIssue =
      paramParsed.error.issues[0]?.message ?? 'Identificador de excepción inválido.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    await eliminarExcepcionAdmin(c.env, auth, paramParsed.data.id);
    return c.json(
      { ok: true, mensaje: 'Excepción levantada correctamente.' },
      200,
    );
  } catch (err) {
    if (err instanceof ExcepcionPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    if (err instanceof ExcepcionNoEncontradaError) {
      return c.json({ ok: false, error: err.message }, 404);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al levantar la excepción de agenda.';
    return c.json({ ok: false, error: message }, 500);
  }
});
