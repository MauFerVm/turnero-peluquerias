import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { GaleriaImagenAdminItem } from '../../../shared/schemas/galeria';
import { rbacGuard } from '../middlewares/rbacGuard';
import { adminGaleriaRoutes } from '../routes/adminGaleria';
import type { ApiEnv, AuthContext, EnvBindings } from '../types';
import {
  editarDescripcionImagenGaleriaAdmin,
  eliminarImagenGaleriaAdmin,
  esRutaStorageEliminable,
  type GaleriaAdminServiceDeps,
  GaleriaNoEncontradaError,
  GaleriaPermisoDenegadoError,
  GaleriaValidacionError,
  reordenarImagenesGaleriaAdmin,
} from './galeriaAdminService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const PELUQUERO_ID = '33333333-3333-4333-8333-333333333333';

const IMG_1_ID = 'aaaaaaaa-1111-4111-8111-111111111111';
const IMG_2_ID = 'bbbbbbbb-2222-4222-8222-222222222222';
const IMG_3_ID = 'cccccccc-3333-4333-8333-333333333333';
const IMG_AJENA_ID = 'dddddddd-4444-4444-8444-444444444444';

const ENV_MOCK: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
};

const AUTH_ADMIN: AuthContext = {
  usuarioId: ADMIN_ID,
  negocioId: NEGOCIO_ID,
  rol: 'admin',
  esPeluquero: true,
  usuario: {
    id: ADMIN_ID,
    nombre: 'Ana',
    apellido: 'Gómez',
    correo: 'ana@peluqueriademo.com.ar',
    rol: 'admin',
    es_peluquero: true,
  },
};

const AUTH_PELUQUERO: AuthContext = {
  usuarioId: PELUQUERO_ID,
  negocioId: NEGOCIO_ID,
  rol: 'peluquero',
  esPeluquero: true,
  usuario: {
    id: PELUQUERO_ID,
    nombre: 'Martín',
    apellido: 'Gómez',
    correo: 'martin@peluqueriademo.com.ar',
    rol: 'peluquero',
    es_peluquero: true,
  },
};

function crearImagenMock(
  id: string,
  orden: number,
  overrides: Partial<GaleriaImagenAdminItem> = {},
): GaleriaImagenAdminItem {
  return {
    id,
    url_publica: `https://example.supabase.co/storage/v1/object/public/galeria-negocios/${NEGOCIO_ID}/${id}.jpg`,
    ruta_storage: `${NEGOCIO_ID}/${id}.jpg`,
    descripcion: `Trabajo ${orden}`,
    orden,
    creado_el: `2026-12-30T10:0${orden}:00.000Z`,
    ...overrides,
  };
}

describe('editarDescripcionImagenGaleriaAdmin — Edición, limpieza, límite 150 y 404', () => {
  it('actualiza descripción válida, permite vaciarla a null y rechaza > 150 caracteres o ID inexistente', async () => {
    const actualizarSpy = vi.fn<
      GaleriaAdminServiceDeps['actualizarDescripcionImagenGaleriaBd']
    >(async (_env, params) =>
      params.imagenId === IMG_1_ID
        ? crearImagenMock(IMG_1_ID, 1, { descripcion: params.descripcion })
        : null,
    );

    const editada = await editarDescripcionImagenGaleriaAdmin(
      ENV_MOCK,
      AUTH_ADMIN,
      IMG_1_ID,
      { descripcion: '  Balayage miel cálido  ' },
      { actualizarDescripcionImagenGaleriaBd: actualizarSpy },
    );
    expect(editada.imagen.descripcion).toBe('Balayage miel cálido');

    const vaciada = await editarDescripcionImagenGaleriaAdmin(
      ENV_MOCK,
      AUTH_ADMIN,
      IMG_1_ID,
      { descripcion: '   ' },
      { actualizarDescripcionImagenGaleriaBd: actualizarSpy },
    );
    expect(vaciada.imagen.descripcion).toBeNull();

    // Rechaza > 150 caracteres sin tocar la BD
    actualizarSpy.mockClear();
    await expect(
      editarDescripcionImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        IMG_1_ID,
        { descripcion: 'x'.repeat(151) },
        { actualizarDescripcionImagenGaleriaBd: actualizarSpy },
      ),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);
    expect(actualizarSpy).not.toHaveBeenCalled();

    // 404 si pertenece a otro negocio o no existe
    await expect(
      editarDescripcionImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        IMG_AJENA_ID,
        { descripcion: 'Texto válido' },
        { actualizarDescripcionImagenGaleriaBd: actualizarSpy },
      ),
    ).rejects.toBeInstanceOf(GaleriaNoEncontradaError);
  });
});

describe('reordenarImagenesGaleriaAdmin — Orden secuencial 1..N y validaciones', () => {
  const activas = [
    crearImagenMock(IMG_1_ID, 1),
    crearImagenMock(IMG_2_ID, 2),
    crearImagenMock(IMG_3_ID, 3),
  ];

  it('asigna orden secuencial 1..N y rechaza duplicados, IDs inválidos, ajenos o incompletos', async () => {
    const actualizarOrdenSpy = vi.fn<
      GaleriaAdminServiceDeps['actualizarOrdenSecuencialGaleriaBd']
    >(async () => {});

    const res = await reordenarImagenesGaleriaAdmin(
      ENV_MOCK,
      AUTH_ADMIN,
      { orden_ids: [IMG_3_ID, IMG_1_ID, IMG_2_ID] },
      {
        listarImagenesGaleriaAdmin: vi.fn(async () => activas),
        actualizarOrdenSecuencialGaleriaBd: actualizarOrdenSpy,
      },
    );

    expect(actualizarOrdenSpy).toHaveBeenCalledWith(ENV_MOCK, {
      negocioId: NEGOCIO_ID,
      ordenIds: [IMG_3_ID, IMG_1_ID, IMG_2_ID],
    });
    expect(res.imagenes.map((i) => ({ id: i.id, orden: i.orden }))).toEqual([
      { id: IMG_3_ID, orden: 1 },
      { id: IMG_1_ID, orden: 2 },
      { id: IMG_2_ID, orden: 3 },
    ]);

    // Duplicados
    await expect(
      reordenarImagenesGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        { orden_ids: [IMG_1_ID, IMG_1_ID, IMG_2_ID] },
        { listarImagenesGaleriaAdmin: vi.fn(async () => activas) },
      ),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);

    // ID no-UUID
    await expect(
      reordenarImagenesGaleriaAdmin(ENV_MOCK, AUTH_ADMIN, {
        orden_ids: ['no-es-uuid'],
      }),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);

    // ID ajeno al negocio
    await expect(
      reordenarImagenesGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        { orden_ids: [IMG_1_ID, IMG_2_ID, IMG_AJENA_ID] },
        { listarImagenesGaleriaAdmin: vi.fn(async () => activas) },
      ),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);

    // Subconjunto incompleto (omite IMG_3_ID)
    await expect(
      reordenarImagenesGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        { orden_ids: [IMG_2_ID, IMG_1_ID] },
        { listarImagenesGaleriaAdmin: vi.fn(async () => activas) },
      ),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);
  });
});

describe('eliminarImagenGaleriaAdmin — Soft delete + Storage vs. imagen semilla', () => {
  it('ejecuta soft delete + borrado físico en Storage cuando ruta_storage es interna', async () => {
    const imgReal = crearImagenMock(IMG_1_ID, 1, {
      ruta_storage: `${NEGOCIO_ID}/${IMG_1_ID}.webp`,
    });
    const softDeleteSpy = vi.fn<
      GaleriaAdminServiceDeps['archivarImagenGaleriaSoftDeleteBd']
    >(async () => true);
    const eliminarStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['eliminarArchivoGaleriaStorage']
    >(async () => {});

    const res = await eliminarImagenGaleriaAdmin(ENV_MOCK, AUTH_ADMIN, IMG_1_ID, {
      ahora: new Date('2026-12-30T22:00:00.000Z'),
      buscarImagenGaleriaActivaPorId: vi.fn(async () => imgReal),
      archivarImagenGaleriaSoftDeleteBd: softDeleteSpy,
      eliminarArchivoGaleriaStorage: eliminarStorageSpy,
      obtenerCupoMaxFotosGaleriaNegocio: vi.fn(async () => 10),
      listarImagenesGaleriaAdmin: vi.fn(async () => [crearImagenMock(IMG_2_ID, 2)]),
    });

    expect(softDeleteSpy).toHaveBeenCalledWith(ENV_MOCK, {
      negocioId: NEGOCIO_ID,
      imagenId: IMG_1_ID,
      eliminadoElIso: '2026-12-30T22:00:00.000Z',
    });
    expect(eliminarStorageSpy).toHaveBeenCalledWith(
      ENV_MOCK,
      `${NEGOCIO_ID}/${IMG_1_ID}.webp`,
    );
    expect(res).toEqual({
      eliminada_id: IMG_1_ID,
      eliminado_storage: true,
      total_activas: 1,
      max_fotos_galeria: 10,
    });
  });

  it('omite el borrado en Storage sin fallar cuando es una imagen semilla sin ruta_storage o con URL externa', async () => {
    expect(esRutaStorageEliminable('')).toBe(false);
    expect(esRutaStorageEliminable('   ')).toBe(false);
    expect(esRutaStorageEliminable(null)).toBe(false);
    expect(esRutaStorageEliminable('https://images.unsplash.com/photo-1')).toBe(
      false,
    );
    expect(esRutaStorageEliminable(`${NEGOCIO_ID}/foto.jpg`)).toBe(true);

    const eliminarStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['eliminarArchivoGaleriaStorage']
    >(async () => {});

    for (const rutaSemilla of ['', 'https://images.unsplash.com/photo-1']) {
      const res = await eliminarImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        IMG_2_ID,
        {
          buscarImagenGaleriaActivaPorId: vi.fn(async () =>
            crearImagenMock(IMG_2_ID, 2, { ruta_storage: rutaSemilla }),
          ),
          archivarImagenGaleriaSoftDeleteBd: vi.fn(async () => true),
          eliminarArchivoGaleriaStorage: eliminarStorageSpy,
          obtenerCupoMaxFotosGaleriaNegocio: vi.fn(async () => 10),
          listarImagenesGaleriaAdmin: vi.fn(async () => []),
        },
      );
      expect(res.eliminado_storage).toBe(false);
      expect(res.total_activas).toBe(0);
    }

    expect(eliminarStorageSpy).not.toHaveBeenCalled();
  });
});

describe('RBAC y precedencia de rutas HTTP en adminGaleriaRoutes', () => {
  it('restringe PATCH /orden, PATCH /:id y DELETE /:id solo a admin y no captura /orden como :id', async () => {
    await expect(
      editarDescripcionImagenGaleriaAdmin(ENV_MOCK, AUTH_PELUQUERO, IMG_1_ID, {
        descripcion: 'Intento peluquero',
      }),
    ).rejects.toBeInstanceOf(GaleriaPermisoDenegadoError);

    await expect(
      reordenarImagenesGaleriaAdmin(ENV_MOCK, AUTH_PELUQUERO, {
        orden_ids: [IMG_1_ID],
      }),
    ).rejects.toBeInstanceOf(GaleriaPermisoDenegadoError);

    await expect(
      eliminarImagenGaleriaAdmin(ENV_MOCK, AUTH_PELUQUERO, IMG_1_ID),
    ).rejects.toBeInstanceOf(GaleriaPermisoDenegadoError);

    // 1) Con peluquero -> 403 en las 3 rutas HTTP
    const appPeluquero = new Hono<ApiEnv>();
    appPeluquero.use('*', async (c, next) => {
      c.set('auth', AUTH_PELUQUERO);
      await next();
    });
    appPeluquero.use('/admin/galeria', rbacGuard('admin'));
    appPeluquero.use('/admin/galeria/*', rbacGuard('admin'));
    appPeluquero.route('/admin/galeria', adminGaleriaRoutes);

    expect(
      (
        await appPeluquero.request(
          'http://localhost/admin/galeria/orden',
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orden_ids: [IMG_1_ID] }),
          },
          ENV_MOCK,
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await appPeluquero.request(
          `http://localhost/admin/galeria/${IMG_1_ID}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ descripcion: 'Hola' }),
          },
          ENV_MOCK,
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await appPeluquero.request(
          `http://localhost/admin/galeria/${IMG_1_ID}`,
          { method: 'DELETE' },
          ENV_MOCK,
        )
      ).status,
    ).toBe(403);

    // 2) Precedencia /orden vs /:id con admin: si :id capturara "orden", respondería
    // "El identificador de la imagen no es un UUID válido." en vez de validar orden_ids.
    const appAdmin = new Hono<ApiEnv>();
    appAdmin.use('*', async (c, next) => {
      c.set('auth', AUTH_ADMIN);
      await next();
    });
    appAdmin.route('/admin/galeria', adminGaleriaRoutes);

    const resOrdenInvalido = await appAdmin.request(
      'http://localhost/admin/galeria/orden',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orden_ids: [] }),
      },
      ENV_MOCK,
    );
    expect(resOrdenInvalido.status).toBe(400);
    const jsonOrden = (await resOrdenInvalido.json()) as { error: string };
    expect(jsonOrden.error).toContain('al menos una imagen para reordenar');
  });
});
