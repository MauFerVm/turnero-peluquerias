import { Hono } from 'hono';
import { tenantResolver } from '../middlewares/tenantResolver';
import {
  esEstadoSuscripcionBloqueado,
  MENSAJE_SITIO_SUSPENDIDO,
} from '../middlewares/tenantStatusGuard';
import { obtenerPerfilPublicoNegocio } from '../services/negocioAdminService';
import type { ApiEnv } from '../types';

export const publicNegocioRoutes = new Hono<ApiEnv>();

publicNegocioRoutes.use('*', tenantResolver);

publicNegocioRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'no-store');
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

  // Cuando el negocio está en estado `pausado` o `baja`, no exponemos datos operativos,
  // horarios, galería ni motivos comerciales; devolvemos únicamente el estado neutro.
  if (esEstadoSuscripcionBloqueado(tenant.estado_suscripcion)) {
    return c.json(
      {
        ok: true,
        suspendido: true,
        mensaje: MENSAJE_SITIO_SUSPENDIDO,
      },
      200,
    );
  }

  try {
    const perfil = await obtenerPerfilPublicoNegocio(c.env, tenant);

    return c.json(
      {
        ok: true,
        suspendido: false,
        negocio: perfil.negocio,
        horarios: perfil.horarios,
        galeria: perfil.galeria,
        servicios: perfil.servicios,
        total_peluqueros_activos: perfil.total_peluqueros_activos,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error interno al consultar la información pública del local.';
    return c.json({ ok: false, error: message }, 500);
  }
});
