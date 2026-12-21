import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { tenantResolver } from './middlewares/tenantResolver';
import { tenantStatusGuard } from './middlewares/tenantStatusGuard';
import { authRoutes } from './routes/auth';
import { healthRoutes } from './routes/health';
import { publicNegocioRoutes } from './routes/publicNegocio';
import type { ApiEnv } from './types';

const app = new Hono<ApiEnv>().basePath('/api');

app.route('/health', healthRoutes);
app.route('/public/negocio', publicNegocioRoutes);

// Bloqueo automático para negocios en estado `pausado` o `baja`:
// - Bloquea reservas nuevas (POST /api/public/turnos), reprogramaciones y login (/api/auth/*)
// - Deja pasar únicamente consulta (GET /api/public/turnos/:token) y cancelación
//   (POST /api/public/turnos/:token/cancelar) para turnos existentes.
app.use('/public/turnos', tenantResolver, tenantStatusGuard);
app.use('/public/turnos/*', tenantResolver, tenantStatusGuard);
app.use('/auth/*', tenantResolver, tenantStatusGuard);

app.route('/auth', authRoutes);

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
