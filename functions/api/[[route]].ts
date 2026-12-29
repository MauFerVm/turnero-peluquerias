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
import { publicTurnosAutogestionRoutes } from './routes/publicTurnosAutogestion';
import type { ApiEnv } from './types';

const app = new Hono<ApiEnv>().basePath('/api');

app.route('/health', healthRoutes);
app.route('/public/negocio', publicNegocioRoutes);

// Bloqueo automático por estado del negocio (ver `evaluarAccesoPorEstadoNegocio`):
// - `pausado`: bloquea reservas nuevas, login y reprogramaciones (403 REPROGRAMACION_NO_DISPONIBLE);
//   deja pasar consulta (GET /api/public/turnos/:token) y cancelación (POST .../cancelar).
// - `baja`: bloquea todo, incluida la autogestión por token.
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
app.route('/public/turnos', publicTurnosAutogestionRoutes);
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
