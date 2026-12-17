import { Hono } from 'hono';
import { obtenerConfiguracionPlataforma } from '../repositories/configuracionPlataformaRepository';
import type { ApiEnv } from '../types';

export const healthRoutes = new Hono<ApiEnv>();

healthRoutes.get('/', async (c) => {
  try {
    const configuracion = await obtenerConfiguracionPlataforma(c.env);

    return c.json(
      {
        ok: true,
        status: 'healthy',
        timestamp: new Date().toISOString(),
        configuracion_plataforma: configuracion,
      },
      200,
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error desconocido verificando salud del sistema';

    return c.json(
      {
        ok: false,
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: message,
      },
      500,
    );
  }
});
