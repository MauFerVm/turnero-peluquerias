import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actualizarNegocioSchema,
  normalizarPlantillaLanding,
  plantillaLandingSchema,
} from '../../../shared/schemas/negocio';
import type { ApiEnv, AuthContext, EnvBindings, NegocioTenant } from '../types';

const { actualizarMock } = vi.hoisted(() => ({ actualizarMock: vi.fn() }));

vi.mock('../repositories/negociosRepository', () => ({
  actualizarDatosNegocioPorId: actualizarMock,
  obtenerNegocioActivoPorId: vi.fn(),
}));
vi.mock('../repositories/galeriaPublicaRepository', () => ({
  listarGaleriaPublicaPorNegocio: vi.fn(async () => []),
}));
vi.mock('../repositories/horariosRepository', () => ({
  listarHorariosNegocioActivos: vi.fn(async () => []),
}));
vi.mock('../repositories/serviciosRepository', () => ({
  listarServiciosPublicosActivosPorNegocio: vi.fn(async () => []),
}));
vi.mock('../repositories/usuariosRepository', () => ({
  listarIdsPeluquerosActivosPorNegocio: vi.fn(async () => ['peluquero-1']),
}));

import { adminNegocioRoutes } from '../routes/adminNegocio';
import { obtenerPerfilPublicoNegocio } from './negocioAdminService';

const ENV: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
};

function crearTenant(plantilla: unknown): NegocioTenant {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    plantilla_landing: plantilla as NegocioTenant['plantilla_landing'],
    nombre_comercial: 'Peluquería Demo',
    subdominio_prueba: 'demo.turnero.local',
    dominio_personalizado: null,
    clave_config_estatica: 'peluqueria-demo',
    direccion: 'Av. Principal 1234',
    url_google_maps: null,
    whatsapp: null,
    instagram: null,
    facebook: null,
    correo_contacto: null,
    foto_portada_url: null,
    sobre_nosotros: null,
    margen_cancelacion_horas: 2,
    max_fotos_galeria: 10,
    max_turnos_activos_cliente: 2,
    estado_suscripcion: 'activo',
  };
}

const AUTH_ADMIN: AuthContext = {
  usuarioId: '22222222-2222-4222-8222-222222222222',
  negocioId: '11111111-1111-4111-8111-111111111111',
  rol: 'admin',
  esPeluquero: false,
  usuario: {
    id: '22222222-2222-4222-8222-222222222222',
    nombre: 'Ana',
    apellido: 'Admin',
    correo: 'admin@peluqueriademo.com.ar',
    rol: 'admin',
    es_peluquero: false,
  },
};

function crearApp(): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();
  app.use('/admin/*', async (c, next) => {
    c.set('auth', AUTH_ADMIN);
    await next();
  });
  app.route('/admin/negocio', adminNegocioRoutes);
  return app;
}

function patch(app: Hono<ApiEnv>, body: unknown) {
  return app.request(
    'http://localhost/admin/negocio',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    ENV,
  );
}

beforeEach(() => {
  actualizarMock.mockReset();
});

describe('contrato Zod de plantilla_landing', () => {
  it('acepta solo clasica | bandas y normaliza cualquier otro valor a clasica', () => {
    expect(plantillaLandingSchema.parse('clasica')).toBe('clasica');
    expect(plantillaLandingSchema.parse('bandas')).toBe('bandas');
    expect(plantillaLandingSchema.safeParse('otra').success).toBe(false);
    expect(plantillaLandingSchema.safeParse(null).success).toBe(false);
    expect(normalizarPlantillaLanding('bandas')).toBe('bandas');
    expect(normalizarPlantillaLanding('rara')).toBe('clasica');
    expect(normalizarPlantillaLanding(undefined)).toBe('clasica');
  });

  it('actualizarNegocioSchema descarta plantilla_landing y no la acepta como único campo', () => {
    const conOtros = actualizarNegocioSchema.safeParse({
      direccion: 'Calle 1',
      plantilla_landing: 'bandas',
    });
    expect(conOtros.success).toBe(true);
    if (conOtros.success) {
      expect('plantilla_landing' in conOtros.data).toBe(false);
    }

    expect(
      actualizarNegocioSchema.safeParse({ plantilla_landing: 'bandas' }).success,
    ).toBe(false);
  });
});

describe('GET público: plantilla_landing en el contrato del negocio', () => {
  it('expone plantilla_landing del tenant y cae en clasica ante un valor inesperado', async () => {
    const bandas = await obtenerPerfilPublicoNegocio(ENV, crearTenant('bandas'));
    expect(bandas.negocio.plantilla_landing).toBe('bandas');

    const rara = await obtenerPerfilPublicoNegocio(ENV, crearTenant('rara'));
    expect(rara.negocio.plantilla_landing).toBe('clasica');
  });
});

describe('PATCH /api/admin/negocio no modifica plantilla_landing', () => {
  it('ignora plantilla_landing enviada junto a otros campos (no llega al repositorio)', async () => {
    actualizarMock.mockResolvedValue(crearTenant('clasica'));

    const res = await patch(crearApp(), {
      direccion: 'Calle 1',
      plantilla_landing: 'bandas',
    });

    expect(res.status).toBe(200);
    expect(actualizarMock).toHaveBeenCalledTimes(1);
    const parche = actualizarMock.mock.calls[0]![2] as Record<string, unknown>;
    expect(parche.direccion).toBe('Calle 1');
    expect('plantilla_landing' in parche).toBe(false);

    const json = (await res.json()) as { negocio: Record<string, unknown> };
    expect('plantilla_landing' in json.negocio).toBe(false);
  });

  it('rechaza con 400 un cuerpo que solo intenta cambiar la plantilla', async () => {
    const res = await patch(crearApp(), { plantilla_landing: 'bandas' });
    expect(res.status).toBe(400);
    expect(actualizarMock).not.toHaveBeenCalled();
  });
});
