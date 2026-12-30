import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { MAX_BYTES_IMAGEN_GALERIA } from '../../../shared/schemas/galeria';
import {
  calcularDimensionesProporcionales,
  renombrarArchivoSegunMime,
} from '../../../src/lib/compresionImagen';
import { rbacGuard } from '../middlewares/rbacGuard';
import { adminGaleriaRoutes } from '../routes/adminGaleria';
import type { ApiEnv, AuthContext, EnvBindings } from '../types';
import { validarArchivoImagenGaleria } from '../utils/imagenBinaria';
import {
  CupoGaleriaAlcanzadoError,
  type GaleriaAdminServiceDeps,
  GaleriaPermisoDenegadoError,
  GaleriaValidacionError,
  obtenerGaleriaAdmin,
  subirImagenGaleriaAdmin,
} from './galeriaAdminService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const PELUQUERO_ID = '33333333-3333-4333-8333-333333333333';
const UUID_FOTO = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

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

const BYTES_JPEG_VALIDOS = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const BYTES_PNG_VALIDOS = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const BYTES_WEBP_VALIDOS = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x24, 0x00, 0x00, 0x00, // chunk size
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x20,
]);

describe('validarArchivoImagenGaleria — Magic bytes Uint8Array y límite de 2 MB', () => {
  it('acepta magic bytes reales de JPG, PNG y WebP', () => {
    expect(
      validarArchivoImagenGaleria({
        bytes: BYTES_JPEG_VALIDOS,
        mimeDeclarado: 'image/jpeg',
      }),
    ).toEqual({ ok: true, mimeReal: 'image/jpeg', extension: 'jpg' });

    expect(
      validarArchivoImagenGaleria({
        bytes: BYTES_PNG_VALIDOS,
        mimeDeclarado: 'image/png',
      }),
    ).toEqual({ ok: true, mimeReal: 'image/png', extension: 'png' });

    expect(
      validarArchivoImagenGaleria({
        bytes: BYTES_WEBP_VALIDOS,
        mimeDeclarado: 'image/webp',
      }),
    ).toEqual({ ok: true, mimeReal: 'image/webp', extension: 'webp' });
  });

  it('rechaza archivo falso renombrado a .jpg (texto/HTML con MIME image/jpeg) y MIME no permitido', () => {
    const htmlFalsoRenombradoAJpg = new TextEncoder().encode(
      '<!doctype html><script>alert(1)</script>',
    );

    const resFalso = validarArchivoImagenGaleria({
      bytes: htmlFalsoRenombradoAJpg,
      mimeDeclarado: 'image/jpeg',
    });
    expect(resFalso.ok).toBe(false);

    const resSvg = validarArchivoImagenGaleria({
      bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      mimeDeclarado: 'image/svg+xml',
    });
    expect(resSvg.ok).toBe(false);
  });

  it('acepta exactamente 2 MB con firma JPEG válida y rechaza cualquier tamaño > 2 MB o vacío', () => {
    const exacto2Mb = new Uint8Array(MAX_BYTES_IMAGEN_GALERIA);
    exacto2Mb.set(BYTES_JPEG_VALIDOS, 0);
    expect(
      validarArchivoImagenGaleria({
        bytes: exacto2Mb,
        mimeDeclarado: 'image/jpeg',
      }).ok,
    ).toBe(true);

    const excedido = new Uint8Array(MAX_BYTES_IMAGEN_GALERIA + 1);
    excedido.set(BYTES_JPEG_VALIDOS, 0);
    const resExcedido = validarArchivoImagenGaleria({
      bytes: excedido,
      mimeDeclarado: 'image/jpeg',
    });
    expect(resExcedido.ok).toBe(false);
    if (!resExcedido.ok) {
      expect(resExcedido.error).toContain('2 MB');
    }

    expect(
      validarArchivoImagenGaleria({
        bytes: new Uint8Array(0),
        mimeDeclarado: 'image/jpeg',
      }).ok,
    ).toBe(false);
  });
});

describe('subirImagenGaleriaAdmin — Cupo, Storage, rollback en BD y RBAC', () => {
  it('rechaza con 409 CUPO_GALERIA_ALCANZADO antes de tocar Storage cuando se alcanzó max_fotos_galeria', async () => {
    const subirStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['subirArchivoGaleriaStorage']
    >();
    const insertarBdSpy = vi.fn<
      GaleriaAdminServiceDeps['insertarImagenGaleriaBd']
    >();

    await expect(
      subirImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        {
          bytes: BYTES_JPEG_VALIDOS,
          mimeDeclarado: 'image/jpeg',
          descripcionRaw: 'Corte fade',
        },
        {
          obtenerCupoMaxFotosGaleriaNegocio: vi.fn(async () => 2),
          listarImagenesGaleriaAdmin: vi.fn(async () => [
            {
              id: 'img-1',
              url_publica: 'https://cdn/1.jpg',
              ruta_storage: `${NEGOCIO_ID}/1.jpg`,
              descripcion: null,
              orden: 1,
              creado_el: '2026-12-30T10:00:00.000Z',
            },
            {
              id: 'img-2',
              url_publica: 'https://cdn/2.jpg',
              ruta_storage: `${NEGOCIO_ID}/2.jpg`,
              descripcion: null,
              orden: 2,
              creado_el: '2026-12-30T11:00:00.000Z',
            },
          ]),
          subirArchivoGaleriaStorage: subirStorageSpy,
          insertarImagenGaleriaBd: insertarBdSpy,
        },
      ),
    ).rejects.toMatchObject({
      codigo: 'CUPO_GALERIA_ALCANZADO',
      max_fotos_galeria: 2,
    } satisfies Partial<CupoGaleriaAlcanzadoError>);

    expect(subirStorageSpy).not.toHaveBeenCalled();
    expect(insertarBdSpy).not.toHaveBeenCalled();
  });

  it('ejecuta rollback borrando el objeto de Storage si falla el INSERT en Postgres (sin dejar huérfanos)', async () => {
    const rutaEsperada = `${NEGOCIO_ID}/${UUID_FOTO}.webp`;
    const subirStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['subirArchivoGaleriaStorage']
    >(async () => ({
      urlPublica: `https://example.supabase.co/storage/v1/object/public/galeria-negocios/${rutaEsperada}`,
    }));
    const eliminarStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['eliminarArchivoGaleriaStorage']
    >(async () => {});

    await expect(
      subirImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        {
          bytes: BYTES_WEBP_VALIDOS,
          mimeDeclarado: 'image/webp',
          descripcionRaw: 'Balayage',
        },
        {
          generarUuid: () => UUID_FOTO,
          obtenerCupoMaxFotosGaleriaNegocio: vi.fn(async () => 10),
          listarImagenesGaleriaAdmin: vi.fn(async () => []),
          subirArchivoGaleriaStorage: subirStorageSpy,
          eliminarArchivoGaleriaStorage: eliminarStorageSpy,
          insertarImagenGaleriaBd: vi.fn(async () => {
            throw new Error('Fallo simulado de conexión a PostgreSQL');
          }),
        },
      ),
    ).rejects.toThrow('Fallo simulado de conexión a PostgreSQL');

    expect(subirStorageSpy).toHaveBeenCalledTimes(1);
    expect(eliminarStorageSpy).toHaveBeenCalledTimes(1);
    expect(eliminarStorageSpy).toHaveBeenCalledWith(ENV_MOCK, rutaEsperada);
  });

  it('sube correctamente calculando max(orden) + 1 y rechaza archivos > 2 MB sin tocar Storage', async () => {
    const subirStorageSpy = vi.fn<
      GaleriaAdminServiceDeps['subirArchivoGaleriaStorage']
    >(async (_env, { rutaStorage }) => ({
      urlPublica: `https://cdn/${rutaStorage}`,
    }));
    const insertarBdSpy = vi.fn<
      GaleriaAdminServiceDeps['insertarImagenGaleriaBd']
    >(async (_env, params) => ({
      id: 'img-nueva',
      url_publica: params.urlPublica,
      ruta_storage: params.rutaStorage,
      descripcion: params.descripcion,
      orden: params.orden,
      creado_el: '2026-12-30T20:00:00.000Z',
    }));

    const excedido = new Uint8Array(MAX_BYTES_IMAGEN_GALERIA + 10);
    excedido.set(BYTES_JPEG_VALIDOS, 0);
    await expect(
      subirImagenGaleriaAdmin(
        ENV_MOCK,
        AUTH_ADMIN,
        { bytes: excedido, mimeDeclarado: 'image/jpeg', descripcionRaw: null },
        { subirArchivoGaleriaStorage: subirStorageSpy },
      ),
    ).rejects.toBeInstanceOf(GaleriaValidacionError);
    expect(subirStorageSpy).not.toHaveBeenCalled();

    const ok = await subirImagenGaleriaAdmin(
      ENV_MOCK,
      AUTH_ADMIN,
      {
        bytes: BYTES_JPEG_VALIDOS,
        mimeDeclarado: 'image/jpeg',
        descripcionRaw: '  Degradé clásico  ',
      },
      {
        generarUuid: () => UUID_FOTO,
        obtenerCupoMaxFotosGaleriaNegocio: vi.fn(async () => 10),
        listarImagenesGaleriaAdmin: vi.fn(async () => [
          {
            id: 'prev-1',
            url_publica: 'https://cdn/prev.jpg',
            ruta_storage: `${NEGOCIO_ID}/prev.jpg`,
            descripcion: null,
            orden: 3,
            creado_el: '2026-12-30T10:00:00.000Z',
          },
        ]),
        subirArchivoGaleriaStorage: subirStorageSpy,
        insertarImagenGaleriaBd: insertarBdSpy,
      },
    );

    expect(ok.imagen.orden).toBe(4);
    expect(ok.imagen.descripcion).toBe('Degradé clásico');
    expect(ok.imagen.ruta_storage).toBe(`${NEGOCIO_ID}/${UUID_FOTO}.jpg`);
    expect(ok.total_activas).toBe(2);
  });

  it('restringe RBAC estrictamente a admin tanto en servicio como en el middleware HTTP de Hono', async () => {
    await expect(
      obtenerGaleriaAdmin(ENV_MOCK, AUTH_PELUQUERO),
    ).rejects.toBeInstanceOf(GaleriaPermisoDenegadoError);

    await expect(
      subirImagenGaleriaAdmin(ENV_MOCK, AUTH_PELUQUERO, {
        bytes: BYTES_JPEG_VALIDOS,
        mimeDeclarado: 'image/jpeg',
        descripcionRaw: null,
      }),
    ).rejects.toBeInstanceOf(GaleriaPermisoDenegadoError);

    // Prueba HTTP sobre Hono verificando rbacGuard('admin') antes de adminGaleriaRoutes
    const testApp = new Hono<ApiEnv>();
    testApp.use('*', async (c, next) => {
      c.set('auth', AUTH_PELUQUERO);
      await next();
    });
    testApp.use('/admin/galeria', rbacGuard('admin'));
    testApp.use('/admin/galeria/*', rbacGuard('admin'));
    testApp.route('/admin/galeria', adminGaleriaRoutes);

    const resGet = await testApp.request(
      'http://localhost/admin/galeria',
      { method: 'GET' },
      ENV_MOCK,
    );
    expect(resGet.status).toBe(403);

    const form = new FormData();
    form.append(
      'archivo',
      new File([BYTES_JPEG_VALIDOS], 'foto.jpg', { type: 'image/jpeg' }),
    );
    const resPost = await testApp.request(
      'http://localhost/admin/galeria',
      { method: 'POST', body: form },
      ENV_MOCK,
    );
    expect(resPost.status).toBe(403);
  });
});

describe('compresionImagen — Redimensionado proporcional sin agrandar y extensión', () => {
  it('redimensiona fotos grandes de celular (4000×3000 → 1400×1050) y conserva intactas imágenes menores', () => {
    expect(calcularDimensionesProporcionales(4000, 3000, 1400)).toEqual({
      ancho: 1400,
      alto: 1050,
    });
    expect(calcularDimensionesProporcionales(900, 1200, 1400)).toEqual({
      ancho: 900,
      alto: 1200,
    });
    expect(renombrarArchivoSegunMime('IMG_8492.PNG', 'image/webp')).toBe(
      'IMG_8492.webp',
    );
    expect(renombrarArchivoSegunMime('trabajo.heic.png', 'image/jpeg')).toBe(
      'trabajo.heic.jpg',
    );
  });
});
