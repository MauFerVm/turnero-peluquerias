import { Hono } from 'hono';
import { crearTurnoPublicoSchema } from '../../../shared/schemas/turnosPublicos';
import { turnstileVerify } from '../middlewares/turnstileVerify';
import {
  crearReservaPublica,
  ReservaConflictoHorarioError,
  ReservaNoEncontradaError,
  ReservaValidacionNegocioError,
} from '../services/turnosPublicosService';
import type { ApiEnv } from '../types';
import { extraerOrigenPeticion } from '../utils/emailTemplates';

export const publicTurnosRoutes = new Hono<ApiEnv>();

publicTurnosRoutes.post('/', turnstileVerify, async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) {
    return c.json({ ok: false, error: 'Negocio no resuelto.' }, 404);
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

  const parsed = crearTurnoPublicoSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ??
      'Los datos ingresados para la reserva no son válidos.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const origin = extraerOrigenPeticion(c.req.url);
    const resultado = await crearReservaPublica(c.env, tenant, parsed.data, {
      origin,
    });
    return c.json({ ok: true, ...resultado }, 201);
  } catch (err) {
    if (err instanceof ReservaConflictoHorarioError) {
      return c.json(
        {
          ok: false,
          codigo: err.codigo,
          error: err.message,
        },
        409,
      );
    }

    if (err instanceof ReservaNoEncontradaError) {
      return c.json({ ok: false, error: err.message }, 404);
    }

    if (err instanceof ReservaValidacionNegocioError) {
      return c.json(
        {
          ok: false,
          codigo: err.codigo,
          error: err.message,
        },
        422,
      );
    }

    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al procesar la reserva.';
    return c.json({ ok: false, error: message }, 500);
  }
});
