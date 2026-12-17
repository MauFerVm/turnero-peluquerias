import { createMiddleware } from 'hono/factory';
import type { ApiEnv, EstadoSuscripcion } from '../types';

export const MENSAJE_SITIO_SUSPENDIDO = 'Sitio temporalmente suspendido';

export function esEstadoSuscripcionBloqueado(estado: EstadoSuscripcion): boolean {
  return estado === 'pausado' || estado === 'baja';
}

/**
 * Permite únicamente las operaciones de autogestión permitidas cuando un negocio
 * está en estado `pausado` o `baja`:
 * - GET  /api/public/turnos/:token          (consulta de turno existente)
 * - POST /api/public/turnos/:token/cancelar (cancelación de turno existente)
 *
 * Bloquea reservas nuevas (POST /api/public/turnos), reprogramaciones
 * (POST /api/public/turnos/:token/reprogramar), login (/api/auth/*) y el resto
 * de operaciones protegidas por este guard.
 */
export function esOperacionPermitidaEnSuspension(method: string, path: string): boolean {
  const metodo = method.toUpperCase();
  const rutaNormalizada = path.endsWith('/') && path.length > 1 ? path.slice(0, -1) : path;

  const esConsultaTurnoPorToken =
    metodo === 'GET' && /^\/api\/public\/turnos\/[^/]+$/.test(rutaNormalizada);

  const esCancelacionTurnoPorToken =
    metodo === 'POST' && /^\/api\/public\/turnos\/[^/]+\/cancelar$/.test(rutaNormalizada);

  return esConsultaTurnoPorToken || esCancelacionTurnoPorToken;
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

  if (
    esEstadoSuscripcionBloqueado(tenant.estado_suscripcion) &&
    !esOperacionPermitidaEnSuspension(c.req.method, c.req.path)
  ) {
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
