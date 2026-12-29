import { createMiddleware } from 'hono/factory';
import type { ApiEnv, EstadoSuscripcion } from '../types';

export const MENSAJE_SITIO_SUSPENDIDO = 'Sitio temporalmente suspendido';
export const MENSAJE_REPROGRAMACION_NO_DISPONIBLE =
  'La reprogramación online no está disponible en este momento. Podés cancelar tu turno o comunicarte con el local.';

export function esEstadoSuscripcionBloqueado(estado: EstadoSuscripcion): boolean {
  return estado === 'pausado' || estado === 'baja';
}

function normalizarRuta(path: string): string {
  return path.endsWith('/') && path.length > 1 ? path.slice(0, -1) : path;
}

/**
 * Operaciones de autogestión por token permitidas con el negocio `pausado`:
 * - GET  /api/public/turnos/:token          (consulta de turno existente)
 * - POST /api/public/turnos/:token/cancelar (cancelación de turno existente)
 */
export function esOperacionPermitidaEnSuspension(method: string, path: string): boolean {
  const metodo = method.toUpperCase();
  const ruta = normalizarRuta(path);

  const esConsultaTurnoPorToken =
    metodo === 'GET' && /^\/api\/public\/turnos\/[^/]+$/.test(ruta);

  const esCancelacionTurnoPorToken =
    metodo === 'POST' && /^\/api\/public\/turnos\/[^/]+\/cancelar$/.test(ruta);

  return esConsultaTurnoPorToken || esCancelacionTurnoPorToken;
}

export function esReprogramacionTurnoPorToken(method: string, path: string): boolean {
  return (
    method.toUpperCase() === 'POST' &&
    /^\/api\/public\/turnos\/[^/]+\/reprogramar$/.test(normalizarRuta(path))
  );
}

export type AccesoPorEstadoNegocio =
  | 'permitido'
  | 'reprogramacion_no_disponible'
  | 'bloqueado';

/**
 * Matriz de acceso por `estado_suscripcion`:
 * - `activo` (y estados no bloqueados): todo permitido.
 * - `pausado`: solo consulta y cancelación por token; reprogramar devuelve un código claro; el resto se bloquea.
 * - `baja`: todo bloqueado (incluida la consulta y la cancelación por token).
 */
export function evaluarAccesoPorEstadoNegocio(
  estado: EstadoSuscripcion,
  method: string,
  path: string,
): AccesoPorEstadoNegocio {
  if (!esEstadoSuscripcionBloqueado(estado)) {
    return 'permitido';
  }
  if (estado === 'baja') {
    return 'bloqueado';
  }
  if (esOperacionPermitidaEnSuspension(method, path)) {
    return 'permitido';
  }
  if (esReprogramacionTurnoPorToken(method, path)) {
    return 'reprogramacion_no_disponible';
  }
  return 'bloqueado';
}

/**
 * Middleware reutilizable para bloquear solicitudes sobre negocios en estado
 * `pausado` o `baja`, con mensaje neutro (sin mencionar deuda).
 * Debe ejecutarse después de `tenantResolver`.
 */
export const tenantStatusGuard = createMiddleware<ApiEnv>(async (c, next) => {
  const tenant = c.get('tenant');

  if (!tenant) {
    return c.json(
      {
        ok: false,
        error: 'Negocio no resuelto.',
      },
      404,
    );
  }

  const acceso = evaluarAccesoPorEstadoNegocio(
    tenant.estado_suscripcion,
    c.req.method,
    c.req.path,
  );

  if (acceso === 'reprogramacion_no_disponible') {
    return c.json(
      {
        ok: false,
        suspendido: true,
        codigo: 'REPROGRAMACION_NO_DISPONIBLE',
        error: MENSAJE_REPROGRAMACION_NO_DISPONIBLE,
      },
      403,
    );
  }

  if (acceso === 'bloqueado') {
    return c.json(
      {
        ok: false,
        suspendido: true,
        codigo: 'SITIO_SUSPENDIDO',
        error: MENSAJE_SITIO_SUSPENDIDO,
      },
      503,
    );
  }

  await next();
});
