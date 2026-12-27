import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { authGuard } from './middlewares/authGuard';
import { rbacGuard } from './middlewares/rbacGuard';
import { tenantResolver } from './middlewares/tenantResolver';
import { tenantStatusGuard } from './middlewares/tenantStatusGuard';
import { adminEquipoRoutes } from './routes/adminEquipo';
import { adminExcepcionesRoutes } from './routes/adminExcepciones';
import { adminHorariosRoutes } from './routes/adminHorarios';
import { adminNegocioRoutes } from './routes/adminNegocio';
import { adminServiciosRoutes } from './routes/adminServicios';
import { authRoutes } from './routes/auth';
import { healthRoutes } from './routes/health';
import { publicDisponibilidadRoutes } from './routes/publicDisponibilidad';
import { publicNegocioRoutes } from './routes/publicNegocio';
import { publicTurnosRoutes } from './routes/publicTurnos';
import type { ApiEnv } from './types';

const app = new Hono<ApiEnv>().basePath('/api');

app.route('/health', healthRoutes);
app.route('/public/negocio', publicNegocioRoutes);

// Bloqueo automático para negocios en estado `pausado` o `baja`:
// - Bloquea reservas nuevas (POST /api/public/turnos), reprogramaciones y login (/api/auth/*)
// - Deja pasar únicamente consulta (GET /api/public/turnos/:token) y cancelación
//   (POST /api/public/turnos/:token/cancelar) para turnos existentes.
app.use('/public/disponibilidad', tenantResolver, tenantStatusGuard);
app.use('/public/disponibilidad/*', tenantResolver, tenantStatusGuard);
app.use('/public/turnos', tenantResolver, tenantStatusGuard);
app.use('/public/turnos/*', tenantResolver, tenantStatusGuard);
app.use('/auth', tenantResolver, tenantStatusGuard);
app.use('/auth/*', tenantResolver, tenantStatusGuard);

// Rutas privadas del local: siempre cubiertas por tenantResolver y tenantStatusGuard
// antes de validar sesión (authGuard) y permisos por rol en servidor (rbacGuard).
app.use('/admin', tenantResolver, tenantStatusGuard, authGuard, rbacGuard('admin'));
app.use('/admin/*', tenantResolver, tenantStatusGuard, authGuard, rbacGuard('admin'));
app.use(
  '/panel',
  tenantResolver,
  tenantStatusGuard,
  authGuard,
  rbacGuard('admin', 'peluquero'),
);
app.use(
  '/panel/*',
  tenantResolver,
  tenantStatusGuard,
  authGuard,
  rbacGuard('admin', 'peluquero'),
);

app.route('/public/disponibilidad', publicDisponibilidadRoutes);
app.route('/public/turnos', publicTurnosRoutes);
app.route('/auth', authRoutes);
app.route('/admin/servicios', adminServiciosRoutes);
app.route('/admin/equipo', adminEquipoRoutes);
app.route('/admin/negocio', adminNegocioRoutes);
app.route('/admin/horarios/excepciones', adminExcepcionesRoutes);
app.route('/admin/horarios', adminHorariosRoutes);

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
