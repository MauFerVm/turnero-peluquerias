import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { FranjaHorariaItem } from '../../../shared/schemas/horarios';
import { rbacGuard } from '../middlewares/rbacGuard';
import type { ExcepcionAgendaRow } from '../repositories/excepcionesRepository';
import type { MiembroEquipoRow } from '../repositories/usuariosRepository';
import { adminExcepcionesRoutes } from '../routes/adminExcepciones';
import { adminHorariosRoutes } from '../routes/adminHorarios';
import type { ApiEnv, AuthContext, EnvBindings } from '../types';
import {
  crearExcepcionAdmin,
  ExcepcionPermisoDenegadoError,
  eliminarExcepcionAdmin,
  listarExcepcionesAdmin,
} from './excepcionesService';
import {
  guardarHorariosPeluqueroAdmin,
  HorarioFueraDelLocalError,
  HorarioPermisoDenegadoError,
  type HorariosPeluqueroServiceDeps,
  obtenerHorariosPeluqueroAdmin,
} from './horariosPeluqueroService';
import {
  guardarHorariosNegocioAdmin,
  obtenerHorariosNegocioAdmin,
} from './horariosService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const PELUQUERO_PROPIO_ID = '22222222-2222-4222-8222-222222222222';
const PELUQUERO_AJENO_ID = '33333333-3333-4333-8333-333333333333';
const EXCEPCION_PROPIA_ID = '44444444-4444-4444-8444-444444444444';
const EXCEPCION_GLOBAL_ID = '55555555-5555-4555-8555-555555555555';
const EXCEPCION_AJENA_ID = '66666666-6666-4666-8666-666666666666';

const MOCK_ENV: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  EMAIL_PROVIDER: 'console',
};

const AUTH_PELUQUERO: AuthContext = {
  usuarioId: PELUQUERO_PROPIO_ID,
  negocioId: NEGOCIO_ID,
  rol: 'peluquero',
  esPeluquero: true,
  usuario: {
    id: PELUQUERO_PROPIO_ID,
    nombre: 'Martín',
    apellido: 'Gómez',
    correo: 'martin@peluqueriademo.com.ar',
    rol: 'peluquero',
    es_peluquero: true,
  },
};

const FRANJAS_LOCAL: FranjaHorariaItem[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    dia_semana: 2,
    hora_inicio: '09:00',
    hora_fin: '13:00',
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    dia_semana: 2,
    hora_inicio: '16:00',
    hora_fin: '20:00',
  },
];

const MIEMBRO_PROPIO: MiembroEquipoRow = {
  id: PELUQUERO_PROPIO_ID,
  nombre: 'Martín',
  apellido: 'Gómez',
  correo: 'martin@peluqueriademo.com.ar',
  rol: 'peluquero',
  es_peluquero: true,
  activo: true,
  creado_el: '2026-01-01T10:00:00.000Z',
  actualizado_el: '2026-01-01T10:00:00.000Z',
};

const MIEMBRO_AJENO: MiembroEquipoRow = {
  id: PELUQUERO_AJENO_ID,
  nombre: 'Lucas',
  apellido: 'Pérez',
  correo: 'lucas@peluqueriademo.com.ar',
  rol: 'peluquero',
  es_peluquero: true,
  activo: true,
  creado_el: '2026-01-01T10:00:00.000Z',
  actualizado_el: '2026-01-01T10:00:00.000Z',
};

function crearAppHorariosConSesion(auth: AuthContext): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();
  app.use('/admin/*', async (c, next) => {
    c.set('auth', auth);
    await next();
  });
  app.on('PUT', '/admin/horarios/negocio', rbacGuard('admin'));
  app.use('/admin/horarios', rbacGuard('admin', 'peluquero'));
  app.use('/admin/horarios/*', rbacGuard('admin', 'peluquero'));
  app.route('/admin/horarios', adminHorariosRoutes);
  return app;
}

function crearAppExcepcionesConSesion(auth: AuthContext): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();
  app.use('/admin/*', async (c, next) => {
    c.set('auth', auth);
    await next();
  });
  app.use('/admin/horarios/excepciones', rbacGuard('admin', 'peluquero'));
  app.use('/admin/horarios/excepciones/*', rbacGuard('admin', 'peluquero'));
  app.route('/admin/horarios/excepciones', adminExcepcionesRoutes);
  return app;
}

describe('RBAC rol peluquero — Mis horarios', () => {
  it('permite consultar el horario del local como referencia sin exponer compañeros', async () => {
    const listarPeluquerosSpy = vi.fn();
    const res = await obtenerHorariosNegocioAdmin(MOCK_ENV, AUTH_PELUQUERO, {
      listarHorariosNegocioActivos: vi.fn(async () => FRANJAS_LOCAL),
      listarPeluquerosActivosResumenPorNegocio: listarPeluquerosSpy,
    });

    expect(res.franjas).toEqual(FRANJAS_LOCAL);
    expect(res.peluqueros_activos).toEqual([
      { id: PELUQUERO_PROPIO_ID, nombre: 'Martín', apellido: 'Gómez' },
    ]);
    expect(listarPeluquerosSpy).not.toHaveBeenCalled();
  });

  it('permite ver y editar sus propias franjas dentro del horario del local y rechaza excedentes con 422', async () => {
    const deps: HorariosPeluqueroServiceDeps = {
      buscarMiembroEquipoPorId: vi.fn(async () => MIEMBRO_PROPIO),
      listarHorariosNegocioActivos: vi.fn(async () => FRANJAS_LOCAL),
      listarHorariosPeluqueroActivos: vi.fn(async () => [FRANJAS_LOCAL[0]!]),
      aplicarCambiosHorariosPeluquero: vi.fn(
        async (_env, params: { insertar: Array<Omit<FranjaHorariaItem, 'id'>> }) =>
          params.insertar.map((f, idx) => ({
            id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
            ...f,
          })),
      ),
    };

    const lectura = await obtenerHorariosPeluqueroAdmin(
      MOCK_ENV,
      AUTH_PELUQUERO,
      PELUQUERO_PROPIO_ID,
      deps,
    );
    expect(lectura.peluquero.id).toBe(PELUQUERO_PROPIO_ID);
    expect(lectura.franjas_local).toEqual(FRANJAS_LOCAL);

    const guardado = await guardarHorariosPeluqueroAdmin(
      MOCK_ENV,
      AUTH_PELUQUERO,
      PELUQUERO_PROPIO_ID,
      {
        franjas: [{ dia_semana: 2, hora_inicio: '09:30', hora_fin: '12:30' }],
      },
      deps,
    );
    expect(guardado.franjas).toHaveLength(1);
    expect(guardado.franjas[0]?.hora_inicio).toBe('09:30');

    await expect(
      guardarHorariosPeluqueroAdmin(
        MOCK_ENV,
        AUTH_PELUQUERO,
        PELUQUERO_PROPIO_ID,
        {
          franjas: [{ dia_semana: 2, hora_inicio: '08:00', hora_fin: '12:00' }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(HorarioFueraDelLocalError);
  });

  it('rechaza con 403 editar el horario del local o leer/modificar horarios de otro profesional', async () => {
    await expect(
      guardarHorariosNegocioAdmin(MOCK_ENV, AUTH_PELUQUERO, { franjas: [] }),
    ).rejects.toBeInstanceOf(HorarioPermisoDenegadoError);

    await expect(
      obtenerHorariosPeluqueroAdmin(MOCK_ENV, AUTH_PELUQUERO, PELUQUERO_AJENO_ID),
    ).rejects.toBeInstanceOf(HorarioPermisoDenegadoError);

    await expect(
      guardarHorariosPeluqueroAdmin(MOCK_ENV, AUTH_PELUQUERO, PELUQUERO_AJENO_ID, {
        franjas: [],
      }),
    ).rejects.toBeInstanceOf(HorarioPermisoDenegadoError);

    const app = crearAppHorariosConSesion(AUTH_PELUQUERO);

    const putNegocioRes = await app.request(
      'http://localhost/admin/horarios/negocio',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ franjas: [] }),
      },
      MOCK_ENV,
    );
    expect(putNegocioRes.status).toBe(403);

    const getAjenoRes = await app.request(
      `http://localhost/admin/horarios/peluqueros/${PELUQUERO_AJENO_ID}`,
      { method: 'GET' },
      MOCK_ENV,
    );
    expect(getAjenoRes.status).toBe(403);

    const putAjenoRes = await app.request(
      `http://localhost/admin/horarios/peluqueros/${PELUQUERO_AJENO_ID}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ franjas: [] }),
      },
      MOCK_ENV,
    );
    expect(putAjenoRes.status).toBe(403);
  });
});

describe('RBAC rol peluquero — Mis excepciones', () => {
  const FILA_GLOBAL: ExcepcionAgendaRow = {
    id: EXCEPCION_GLOBAL_ID, negocio_id: NEGOCIO_ID, peluquero_id: null,
    fecha_inicio: '2026-06-20', fecha_fin: '2026-06-20', hora_inicio: null, hora_fin: null,
    motivo: 'Feriado nacional', creado_el: '2026-05-01T12:00:00.000Z',
  };
  const FILA_PROPIA: ExcepcionAgendaRow = {
    id: EXCEPCION_PROPIA_ID, negocio_id: NEGOCIO_ID, peluquero_id: PELUQUERO_PROPIO_ID,
    fecha_inicio: '2026-06-22', fecha_fin: '2026-06-22', hora_inicio: '09:00', hora_fin: '12:00',
    motivo: 'Trámite médico', creado_el: '2026-05-01T12:00:00.000Z',
  };
  const FILA_AJENA: ExcepcionAgendaRow = {
    id: EXCEPCION_AJENA_ID, negocio_id: NEGOCIO_ID, peluquero_id: PELUQUERO_AJENO_ID,
    fecha_inicio: '2026-06-23', fecha_fin: '2026-06-23', hora_inicio: null, hora_fin: null,
    motivo: 'Vacaciones Lucas', creado_el: '2026-05-01T12:00:00.000Z',
  };

  it('lista solo sus propias excepciones y cierres globales, ocultando compañeros y rechazando filtro ajeno', async () => {
    const listado = await listarExcepcionesAdmin(
      MOCK_ENV, AUTH_PELUQUERO, { incluir_pasadas: false },
      {
        ahora: new Date('2026-06-01T12:00:00.000Z'),
        listarExcepcionesAgendaActivas: vi.fn(async () => [FILA_GLOBAL, FILA_PROPIA, FILA_AJENA]),
        listarMiembrosEquipoPorNegocio: vi.fn(async () => [MIEMBRO_PROPIO, MIEMBRO_AJENO]),
      },
    );
    expect(listado.excepciones.map((e) => e.id)).toEqual([EXCEPCION_GLOBAL_ID, EXCEPCION_PROPIA_ID]);
    expect(listado.peluqueros_activos).toEqual([{ id: PELUQUERO_PROPIO_ID, nombre: 'Martín', apellido: 'Gómez' }]);

    await expect(
      listarExcepcionesAdmin(MOCK_ENV, AUTH_PELUQUERO, {
        peluquero_id: PELUQUERO_AJENO_ID,
        incluir_pasadas: false,
      }),
    ).rejects.toBeInstanceOf(ExcepcionPermisoDenegadoError);
  });

  it('permite crear y levantar sus propias excepciones', async () => {
    const archivarSpy = vi.fn(async () => undefined);
    const creada = await crearExcepcionAdmin(
      MOCK_ENV,
      AUTH_PELUQUERO,
      'Peluquería Demo',
      {
        peluquero_id: PELUQUERO_PROPIO_ID,
        fecha_inicio: '2026-06-22',
        fecha_fin: '2026-06-22',
        hora_inicio: '09:00',
        hora_fin: '12:00',
        motivo: 'Trámite médico',
        confirmar_cancelacion_turnos: false,
      },
      undefined,
      {
        ahora: new Date('2026-06-01T12:00:00.000Z'),
        buscarMiembroEquipoPorId: vi.fn(async () => MIEMBRO_PROPIO),
        listarExcepcionesEnRangoFechas: vi.fn(async () => []),
        buscarTurnosConfirmadosEnRangoUtc: vi.fn(async () => []),
        insertarExcepcionAgenda: vi.fn(async () => FILA_PROPIA),
      },
    );
    expect(creada.excepcion.peluquero_id).toBe(PELUQUERO_PROPIO_ID);

    await eliminarExcepcionAdmin(MOCK_ENV, AUTH_PELUQUERO, EXCEPCION_PROPIA_ID, {
      buscarExcepcionActivaPorId: vi.fn(async () => FILA_PROPIA),
      archivarExcepcionSoftDelete: archivarSpy,
    });
    expect(archivarSpy).toHaveBeenCalledWith(
      MOCK_ENV,
      NEGOCIO_ID,
      EXCEPCION_PROPIA_ID,
    );
  });

  it('rechaza con 403 crear/eliminar excepciones globales o de otro profesional', async () => {
    await expect(
      crearExcepcionAdmin(MOCK_ENV, AUTH_PELUQUERO, 'Peluquería Demo', {
        peluquero_id: null,
        fecha_inicio: '2026-06-25',
        fecha_fin: '2026-06-25',
        hora_inicio: null,
        hora_fin: null,
        motivo: 'Intento cierre global',
        confirmar_cancelacion_turnos: false,
      }),
    ).rejects.toBeInstanceOf(ExcepcionPermisoDenegadoError);

    await expect(
      crearExcepcionAdmin(MOCK_ENV, AUTH_PELUQUERO, 'Peluquería Demo', {
        peluquero_id: PELUQUERO_AJENO_ID,
        fecha_inicio: '2026-06-25',
        fecha_fin: '2026-06-25',
        hora_inicio: null,
        hora_fin: null,
        motivo: 'Intento bloquear compañero',
        confirmar_cancelacion_turnos: false,
      }),
    ).rejects.toBeInstanceOf(ExcepcionPermisoDenegadoError);

    await expect(
      eliminarExcepcionAdmin(MOCK_ENV, AUTH_PELUQUERO, EXCEPCION_GLOBAL_ID, {
        buscarExcepcionActivaPorId: vi.fn(async () => FILA_GLOBAL),
      }),
    ).rejects.toBeInstanceOf(ExcepcionPermisoDenegadoError);

    await expect(
      eliminarExcepcionAdmin(MOCK_ENV, AUTH_PELUQUERO, EXCEPCION_AJENA_ID, {
        buscarExcepcionActivaPorId: vi.fn(async () => FILA_AJENA),
      }),
    ).rejects.toBeInstanceOf(ExcepcionPermisoDenegadoError);

    const app = crearAppExcepcionesConSesion(AUTH_PELUQUERO);

    const postGlobalRes = await app.request(
      'http://localhost/admin/horarios/excepciones',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          peluquero_id: null,
          fecha_inicio: '2026-06-25',
          fecha_fin: '2026-06-25',
        }),
      },
      MOCK_ENV,
    );
    expect(postGlobalRes.status).toBe(403);

    const postAjenoRes = await app.request(
      'http://localhost/admin/horarios/excepciones',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          peluquero_id: PELUQUERO_AJENO_ID,
          fecha_inicio: '2026-06-25',
          fecha_fin: '2026-06-25',
        }),
      },
      MOCK_ENV,
    );
    expect(postAjenoRes.status).toBe(403);
  });
});
