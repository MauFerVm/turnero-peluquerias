import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { healthRoutes } from './routes/health';
import { publicNegocioRoutes } from './routes/publicNegocio';
import type { ApiEnv } from './types';

const app = new Hono<ApiEnv>().basePath('/api');

app.route('/health', healthRoutes);
app.route('/public/negocio', publicNegocioRoutes);

app.notFound((c) =>
  c.json(
    {
      ok: false,
      error: 'Endpoint no encontrado',
    },
    404,
  ),
);

export const onRequest = handle(app);
