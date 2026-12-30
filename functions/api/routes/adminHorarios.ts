import { Hono } from 'hono';
import { z } from 'zod';
import { guardarHorariosSemanaSchema } from '../../../shared/schemas/horarios';
import { guardarHorariosPeluqueroSchema } from '../../../shared/schemas/horariosPeluquero';
import { rbacGuard } from '../middlewares/rbacGuard';
import {
  guardarHorariosPeluqueroAdmin,
  HorarioFueraDelLocalError,
  HorarioPermisoDenegadoError,
  obtenerHorariosPeluqueroAdmin,
  PeluqueroNoEncontradoError,
} from '../services/horariosPeluqueroService';
import {
  guardarHorariosNegocioAdmin,
  obtenerHorariosNegocioAdmin,
} from '../services/horariosService';
import type { ApiEnv } from '../types';

export const adminHorariosRoutes = new Hono<ApiEnv>();

const peluqueroIdParamSchema = z.object({
  peluqueroId: z
    .string()
    .uuid('El identificador del profesional no es un UUID válido.'),
});

adminHorariosRoutes.get('/negocio', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  try {
    const data = await obtenerHorariosNegocioAdmin(c.env, auth);
    return c.json({ ok: true, horarios: data }, 200);
  } catch (err) {
    if (err instanceof HorarioPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar los horarios del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminHorariosRoutes.put('/negocio', rbacGuard('admin'), async (c) => {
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
    const data = await guardarHorariosNegocioAdmin(c.env, auth, parsed.data);
    return c.json({ ok: true, horarios: data }, 200);
  } catch (err) {
    if (err instanceof HorarioPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al guardar los horarios del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminHorariosRoutes.get('/peluqueros/:peluqueroId', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = peluqueroIdParamSchema.safeParse({
    peluqueroId: c.req.param('peluqueroId'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ?? 'Identificador inválido.',
      },
      400,
    );
  }

  try {
    const data = await obtenerHorariosPeluqueroAdmin(
      c.env,
      auth,
      paramParsed.data.peluqueroId,
    );
    return c.json({ ok: true, horarios: data }, 200);
  } catch (err) {
    if (err instanceof HorarioPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    if (err instanceof PeluqueroNoEncontradoError) {
      return c.json({ ok: false, error: err.message }, 404);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar los horarios del profesional.';
    return c.json({ ok: false, error: message }, 500);
  }
});

adminHorariosRoutes.put('/peluqueros/:peluqueroId', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No autenticado.' }, 401);
  }

  const paramParsed = peluqueroIdParamSchema.safeParse({
    peluqueroId: c.req.param('peluqueroId'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ?? 'Identificador inválido.',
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

  const parsed = guardarHorariosPeluqueroSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? 'Esquema de horarios inválido.';
    return c.json({ ok: false, error: firstIssue }, 400);
  }

  try {
    const data = await guardarHorariosPeluqueroAdmin(
      c.env,
      auth,
      paramParsed.data.peluqueroId,
      parsed.data,
    );
    return c.json({ ok: true, horarios: data }, 200);
  } catch (err) {
    if (err instanceof HorarioPermisoDenegadoError) {
      return c.json({ ok: false, error: err.message }, 403);
    }
    if (err instanceof PeluqueroNoEncontradoError) {
      return c.json({ ok: false, error: err.message }, 404);
    }
    if (err instanceof HorarioFueraDelLocalError) {
      return c.json({ ok: false, error: err.message }, 422);
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al guardar los horarios del profesional.';
    return c.json({ ok: false, error: message }, 500);
  }
});
