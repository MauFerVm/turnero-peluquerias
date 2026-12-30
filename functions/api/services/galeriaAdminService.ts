import {
  descripcionImagenGaleriaSchema,
  type GaleriaAdminListadoData,
  type GaleriaImagenAdminItem,
} from '../../../shared/schemas/galeria';
import {
  eliminarArchivoGaleriaStorage,
  insertarImagenGaleriaBd,
  listarImagenesGaleriaAdmin,
  obtenerCupoMaxFotosGaleriaNegocio,
  subirArchivoGaleriaStorage,
} from '../repositories/galeriaRepository';
import type { AuthContext, EnvBindings } from '../types';
import { validarArchivoImagenGaleria } from '../utils/imagenBinaria';

export class GaleriaPermisoDenegadoError extends Error {
  constructor(
    mensaje = 'Solo el administrador del local puede gestionar la galería.',
  ) {
    super(mensaje);
    this.name = 'GaleriaPermisoDenegadoError';
  }
}

export class GaleriaValidacionError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'GaleriaValidacionError';
  }
}

export class GaleriaNoEncontradaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'GaleriaNoEncontradaError';
  }
}

export class CupoGaleriaAlcanzadoError extends Error {
  readonly codigo = 'CUPO_GALERIA_ALCANZADO' as const;
  readonly max_fotos_galeria: number;

  constructor(maxFotos: number) {
    super(
      `Alcanzaste el límite máximo de ${maxFotos} fotos activas en la galería de tu local.`,
    );
    this.name = 'CupoGaleriaAlcanzadoError';
    this.max_fotos_galeria = maxFotos;
  }
}

export interface GaleriaAdminServiceDeps {
  generarUuid: () => string;
  obtenerCupoMaxFotosGaleriaNegocio: typeof obtenerCupoMaxFotosGaleriaNegocio;
  listarImagenesGaleriaAdmin: typeof listarImagenesGaleriaAdmin;
  subirArchivoGaleriaStorage: typeof subirArchivoGaleriaStorage;
  eliminarArchivoGaleriaStorage: typeof eliminarArchivoGaleriaStorage;
  insertarImagenGaleriaBd: typeof insertarImagenGaleriaBd;
}

const DEFAULT_DEPS: GaleriaAdminServiceDeps = {
  generarUuid: () => crypto.randomUUID(),
  obtenerCupoMaxFotosGaleriaNegocio,
  listarImagenesGaleriaAdmin,
  subirArchivoGaleriaStorage,
  eliminarArchivoGaleriaStorage,
  insertarImagenGaleriaBd,
};

function exigirRolAdminGaleria(auth: AuthContext): void {
  if (auth.rol !== 'admin') {
    throw new GaleriaPermisoDenegadoError();
  }
}

export async function obtenerGaleriaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  depsOverride: Partial<GaleriaAdminServiceDeps> = {},
): Promise<GaleriaAdminListadoData> {
  exigirRolAdminGaleria(auth);
  const deps: GaleriaAdminServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };

  const [maxFotos, imagenes] = await Promise.all([
    deps.obtenerCupoMaxFotosGaleriaNegocio(env, auth.negocioId),
    deps.listarImagenesGaleriaAdmin(env, auth.negocioId),
  ]);

  if (maxFotos === null) {
    throw new GaleriaNoEncontradaError(
      'No se encontró el negocio asociado a la sesión.',
    );
  }

  return {
    imagenes,
    total_activas: imagenes.length,
    max_fotos_galeria: maxFotos,
  };
}

export interface SubirImagenGaleriaInput {
  bytes: Uint8Array;
  mimeDeclarado: string;
  descripcionRaw: unknown;
}

export interface SubirImagenGaleriaResult {
  imagen: GaleriaImagenAdminItem;
  total_activas: number;
  max_fotos_galeria: number;
}

/**
 * Valida descripción (Zod), tamaño `<= 2 MB`, tipo MIME y `magic bytes` reales (`Uint8Array`),
 * verifica el cupo `max_fotos_galeria` antes de tocar Storage, sube al bucket `galeria-negocios`
 * y registra en `galeria_imagenes` aplicando rollback inmediato sobre Storage si falla el INSERT.
 */
export async function subirImagenGaleriaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  input: SubirImagenGaleriaInput,
  depsOverride: Partial<GaleriaAdminServiceDeps> = {},
): Promise<SubirImagenGaleriaResult> {
  exigirRolAdminGaleria(auth);
  const deps: GaleriaAdminServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };

  const descripcionParsed = descripcionImagenGaleriaSchema.safeParse(
    input.descripcionRaw,
  );
  if (!descripcionParsed.success) {
    throw new GaleriaValidacionError(
      descripcionParsed.error.issues[0]?.message ??
        'La descripción ingresada no es válida.',
    );
  }

  const validacionBinaria = validarArchivoImagenGaleria({
    bytes: input.bytes,
    mimeDeclarado: input.mimeDeclarado,
  });
  if (!validacionBinaria.ok) {
    throw new GaleriaValidacionError(validacionBinaria.error);
  }

  const [maxFotos, imagenesActivas] = await Promise.all([
    deps.obtenerCupoMaxFotosGaleriaNegocio(env, auth.negocioId),
    deps.listarImagenesGaleriaAdmin(env, auth.negocioId),
  ]);

  if (maxFotos === null) {
    throw new GaleriaNoEncontradaError(
      'No se encontró el negocio asociado a la sesión.',
    );
  }

  if (imagenesActivas.length >= maxFotos) {
    throw new CupoGaleriaAlcanzadoError(maxFotos);
  }

  const maxOrdenActual = imagenesActivas.reduce(
    (max, item) => Math.max(max, item.orden),
    0,
  );
  const siguienteOrden =
    imagenesActivas.length === 0 ? 1 : maxOrdenActual + 1;

  const rutaStorage = `${auth.negocioId}/${deps.generarUuid()}.${validacionBinaria.extension}`;

  const { urlPublica } = await deps.subirArchivoGaleriaStorage(env, {
    rutaStorage,
    bytes: input.bytes,
    contentType: validacionBinaria.mimeReal,
  });

  let imagenCreada: GaleriaImagenAdminItem;
  try {
    imagenCreada = await deps.insertarImagenGaleriaBd(env, {
      negocioId: auth.negocioId,
      urlPublica,
      rutaStorage,
      descripcion: descripcionParsed.data,
      orden: siguienteOrden,
    });
  } catch (insertErr) {
    try {
      await deps.eliminarArchivoGaleriaStorage(env, rutaStorage);
    } catch (rollbackErr) {
      console.error(
        '[galeriaAdminService] Error controlado en rollback de Storage:',
        rollbackErr,
      );
    }
    throw insertErr;
  }

  return {
    imagen: imagenCreada,
    total_activas: imagenesActivas.length + 1,
    max_fotos_galeria: maxFotos,
  };
}
