import { Hono } from 'hono';
import { tenantResolver } from '../middlewares/tenantResolver';
import {
  esEstadoSuscripcionBloqueado,
  MENSAJE_SITIO_SUSPENDIDO,
} from '../middlewares/tenantStatusGuard';
import type { ApiEnv } from '../types';

export const publicNegocioRoutes = new Hono<ApiEnv>();

publicNegocioRoutes.use('*', tenantResolver);

publicNegocioRoutes.get('/', (c) => {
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

  // Cuando el negocio está en estado `pausado` o `baja`, no exponemos datos operativos
  // ni motivos comerciales; devolvemos únicamente el estado neutro de suspensión.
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

  return c.json(
    {
      ok: true,
      suspendido: false,
      negocio: {
        nombre_comercial: tenant.nombre_comercial,
        subdominio_prueba: tenant.subdominio_prueba,
        dominio_personalizado: tenant.dominio_personalizado,
        clave_config_estatica: tenant.clave_config_estatica,
        direccion: tenant.direccion,
        url_google_maps: tenant.url_google_maps,
        whatsapp: tenant.whatsapp,
        instagram: tenant.instagram,
        facebook: tenant.facebook,
        correo_contacto: tenant.correo_contacto,
        margen_cancelacion_horas: tenant.margen_cancelacion_horas,
        max_fotos_galeria: tenant.max_fotos_galeria,
        max_turnos_activos_cliente: tenant.max_turnos_activos_cliente,
        estado_suscripcion: tenant.estado_suscripcion,
      },
    },
    200,
  );
});
