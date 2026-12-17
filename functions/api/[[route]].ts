import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { healthRoutes } from './routes/health';
import type { ApiEnv } from './types';

const app = new Hono<ApiEnv>().basePath('/api');

app.route('/health', healthRoutes);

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
