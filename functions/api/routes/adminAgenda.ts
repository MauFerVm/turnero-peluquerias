import { type Context, Hono } from 'hono';
import {
  actualizarAusenciaTurnoSchema,
  agendaTurnoIdParamSchema,
  cancelarTurnoAgendaSchema,
  type ConflictoSolapamientoPasadaResponse,
  consultarAgendaAdminQuerySchema,
  crearClientePasadaSchema,
} from '../../../shared/schemas/agenda';
import {
  AgendaConcurrenciaError,
  AgendaPermisoDenegadoError,
  AgendaReglaNegocioError,
  actualizarAusenciaTurnoAdmin,
  cancelarTurnoAgendaAdmin,
  registrarClientePasadaAdmin,
  SolapamientoClientePasadaError,
} from '../services/agendaAccionesService';
import {
  AgendaNoEncontradoError,
  obtenerAgendaAdmin,
} from '../services/agendaAdminService';
import type { ApiEnv } from '../types';
import { extraerOrigenPeticion } from '../utils/emailTemplates';

export const adminAgendaRoutes = new Hono<ApiEnv>();

function responderErrorAgenda(c: Context<ApiEnv>, err: unknown) {
  if (err instanceof SolapamientoClientePasadaError) {
    const payload: ConflictoSolapamientoPasadaResponse = {
      ok: false,
      codigo: err.codigo,
      requiere_confirmacion: true,
      advertencias: err.advertencias,
      ...(err.proximo_turno_hora !== undefined
        ? { proximo_turno_hora: err.proximo_turno_hora }
        : {}),
      ...(err.minutos_excedidos !== undefined
        ? { minutos_excedidos: err.minutos_excedidos }
        : {}),
      ...(err.pasada_en_curso_hasta_hora !== undefined
        ? { pasada_en_curso_hasta_hora: err.pasada_en_curso_hasta_hora }
        : {}),
      ...(err.fuera_de_horario ? { fuera_de_horario: true } : {}),
      error: err.message,
    };
    return c.json(payload, 409);
  }
  if (err instanceof AgendaConcurrenciaError) {
    return c.json({ ok: false, error: err.message }, 409);
  }
  if (err instanceof AgendaPermisoDenegadoError) {
    return c.json({ ok: false, error: err.message }, 403);
  }
  if (err instanceof AgendaNoEncontradoError) {
    return c.json({ ok: false, error: err.message }, 404);
  }
  if (err instanceof AgendaReglaNegocioError) {
    return c.json({ ok: false, error: err.message }, 422);
  }

  const message =
    err instanceof Error
      ? err.message
      : 'Error interno al procesar la operación en la agenda.';
  return c.json({ ok: false, error: message }, 500);
}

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
    return responderErrorAgenda(c, err);
  }
});

adminAgendaRoutes.post('/turnos/:id/ausente', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const paramParsed = agendaTurnoIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error: paramParsed.error.issues[0]?.message ?? 'ID de turno inválido.',
      },
      400,
    );
  }

  let rawBody: unknown = {};
  const contentType = c.req.header('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json(
        { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
        400,
      );
    }
  }

  const bodyParsed = actualizarAusenciaTurnoSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          bodyParsed.error.issues[0]?.message ??
          'Datos de actualización inválidos.',
      },
      400,
    );
  }

  try {
    const resultado = await actualizarAusenciaTurnoAdmin(
      c.env,
      auth,
      paramParsed.data.id,
      bodyParsed.data,
    );
    return c.json({ ok: true, ...resultado }, 200);
  } catch (err) {
    return responderErrorAgenda(c, err);
  }
});

adminAgendaRoutes.post('/turnos/:id/cancelar', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const paramParsed = agendaTurnoIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error: paramParsed.error.issues[0]?.message ?? 'ID de turno inválido.',
      },
      400,
    );
  }

  let rawBody: unknown = {};
  const contentType = c.req.header('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json(
        { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
        400,
      );
    }
  }

  const bodyParsed = cancelarTurnoAgendaSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          bodyParsed.error.issues[0]?.message ?? 'Motivo de cancelación inválido.',
      },
      400,
    );
  }

  const tenant = c.get('tenant');
  const nombreComercial = tenant?.nombre_comercial ?? 'la peluquería';

  try {
    const resultado = await cancelarTurnoAgendaAdmin(
      c.env,
      auth,
      nombreComercial,
      paramParsed.data.id,
      bodyParsed.data,
      {
        origin: extraerOrigenPeticion(c.req.url),
        whatsappNegocio: tenant?.whatsapp ?? null,
        replyToCorreo: tenant?.correo_contacto ?? null,
      },
    );
    return c.json({ ok: true, ...resultado }, 200);
  } catch (err) {
    return responderErrorAgenda(c, err);
  }
});

adminAgendaRoutes.post('/pasada', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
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

  const bodyParsed = crearClientePasadaSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          bodyParsed.error.issues[0]?.message ??
          'Datos del cliente de pasada inválidos.',
      },
      400,
    );
  }

  try {
    const resultado = await registrarClientePasadaAdmin(
      c.env,
      auth,
      bodyParsed.data,
    );
    return c.json({ ok: true, ...resultado }, 201);
  } catch (err) {
    return responderErrorAgenda(c, err);
  }
});
