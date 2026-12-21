import { createMiddleware } from 'hono/factory';
import type { RolUsuario } from '../../../shared/schemas/auth';
import type { ApiEnv } from '../types';

/**
 * Middleware RBAC de autorización por rol en servidor (`super_admin`, `admin`, `peluquero`).
 * Debe ejecutarse siempre detrás de `authGuard`.
 */
export function rbacGuard(...rolesPermitidos: RolUsuario[]) {
  if (rolesPermitidos.length === 0) {
    throw new Error('rbacGuard requiere al menos un rol permitido.');
  }

  return createMiddleware<ApiEnv>(async (c, next) => {
    const auth = c.get('auth');

    if (!auth) {
      return c.json(
        {
          ok: false,
          error: 'No hay una sesión activa.',
        },
        401,
      );
    }

    if (!rolesPermitidos.includes(auth.rol)) {
      return c.json(
        {
          ok: false,
          error: 'No tenés permisos suficientes para realizar esta acción.',
        },
        403,
      );
    }

    await next();
  });
}
