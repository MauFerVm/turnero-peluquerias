import {
  actualizarDescripcionGaleriaSchema,
  descripcionImagenGaleriaSchema,
  type GaleriaAdminListadoData,
  type GaleriaImagenAdminItem,
  reordenarGaleriaSchema,
} from '../../../shared/schemas/galeria';
import {
  actualizarDescripcionImagenGaleriaBd,
  actualizarOrdenSecuencialGaleriaBd,
  archivarImagenGaleriaSoftDeleteBd,
  buscarImagenGaleriaActivaPorId,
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
  ahora?: Date;
  generarUuid: () => string;
  obtenerCupoMaxFotosGaleriaNegocio: typeof obtenerCupoMaxFotosGaleriaNegocio;
  listarImagenesGaleriaAdmin: typeof listarImagenesGaleriaAdmin;
  buscarImagenGaleriaActivaPorId: typeof buscarImagenGaleriaActivaPorId;
  subirArchivoGaleriaStorage: typeof subirArchivoGaleriaStorage;
  eliminarArchivoGaleriaStorage: typeof eliminarArchivoGaleriaStorage;
  insertarImagenGaleriaBd: typeof insertarImagenGaleriaBd;
  actualizarDescripcionImagenGaleriaBd: typeof actualizarDescripcionImagenGaleriaBd;
  actualizarOrdenSecuencialGaleriaBd: typeof actualizarOrdenSecuencialGaleriaBd;
  archivarImagenGaleriaSoftDeleteBd: typeof archivarImagenGaleriaSoftDeleteBd;
}

const DEFAULT_DEPS: GaleriaAdminServiceDeps = {
  generarUuid: () => crypto.randomUUID(),
  obtenerCupoMaxFotosGaleriaNegocio,
  listarImagenesGaleriaAdmin,
  buscarImagenGaleriaActivaPorId,
  subirArchivoGaleriaStorage,
  eliminarArchivoGaleriaStorage,
  insertarImagenGaleriaBd,
  actualizarDescripcionImagenGaleriaBd,
  actualizarOrdenSecuencialGaleriaBd,
  archivarImagenGaleriaSoftDeleteBd,
};

function exigirRolAdminGaleria(auth: AuthContext): void {
  if (auth.rol !== 'admin') {
    throw new GaleriaPermisoDenegadoError();
  }
}

/**
 * Determina si `ruta_storage` corresponde a un objeto real del bucket `galeria-negocios`
 * (no nula, no vacía y que no sea una URL externa `http://` o `https://`).
 */
export function esRutaStorageEliminable(
  rutaStorage: string | null | undefined,
): rutaStorage is string {
  if (typeof rutaStorage !== 'string') return false;
  const limpia = rutaStorage.trim();
  if (limpia.length === 0) return false;
  return !/^https?:\/\//i.test(limpia);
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

export async function editarDescripcionImagenGaleriaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  imagenId: string,
  rawBody: unknown,
  depsOverride: Partial<GaleriaAdminServiceDeps> = {},
): Promise<{ imagen: GaleriaImagenAdminItem }> {
  exigirRolAdminGaleria(auth);
  const deps: GaleriaAdminServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };

  const bodyParsed = actualizarDescripcionGaleriaSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    throw new GaleriaValidacionError(
      bodyParsed.error.issues[0]?.message ??
        'La descripción ingresada no es válida.',
    );
  }

  const actualizada = await deps.actualizarDescripcionImagenGaleriaBd(env, {
    negocioId: auth.negocioId,
    imagenId,
    descripcion: bodyParsed.data.descripcion,
  });

  if (!actualizada) {
    throw new GaleriaNoEncontradaError(
      'La imagen indicada no existe o ya fue eliminada.',
    );
  }

  return { imagen: actualizada };
}

export async function reordenarImagenesGaleriaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  rawBody: unknown,
  depsOverride: Partial<GaleriaAdminServiceDeps> = {},
): Promise<{ imagenes: GaleriaImagenAdminItem[] }> {
  exigirRolAdminGaleria(auth);
  const deps: GaleriaAdminServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };

  const bodyParsed = reordenarGaleriaSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    throw new GaleriaValidacionError(
      bodyParsed.error.issues[0]?.message ??
        'Los datos de reordenamiento no son válidos.',
    );
  }

  const ordenIds = bodyParsed.data.orden_ids;
  const imagenesActivas = await deps.listarImagenesGaleriaAdmin(
    env,
    auth.negocioId,
  );
  const mapaActivas = new Map(imagenesActivas.map((img) => [img.id, img]));

  for (const id of ordenIds) {
    if (!mapaActivas.has(id)) {
      throw new GaleriaValidacionError(
        'Uno o más identificadores no corresponden a fotos activas de este local.',
      );
    }
  }

  if (ordenIds.length !== imagenesActivas.length) {
    throw new GaleriaValidacionError(
      'El listado de reordenamiento debe incluir todas las fotos activas de la galería.',
    );
  }

  await deps.actualizarOrdenSecuencialGaleriaBd(env, {
    negocioId: auth.negocioId,
    ordenIds,
  });

  const imagenesReordenadas = ordenIds.map((id, idx) => ({
    ...mapaActivas.get(id)!,
    orden: idx + 1,
  }));

  return { imagenes: imagenesReordenadas };
}

export async function eliminarImagenGaleriaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  imagenId: string,
  depsOverride: Partial<GaleriaAdminServiceDeps> = {},
): Promise<{
  eliminada_id: string;
  eliminado_storage: boolean;
  total_activas: number;
  max_fotos_galeria: number;
}> {
  exigirRolAdminGaleria(auth);
  const deps: GaleriaAdminServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();

  const imagen = await deps.buscarImagenGaleriaActivaPorId(env, {
    negocioId: auth.negocioId,
    imagenId,
  });

  if (!imagen) {
    throw new GaleriaNoEncontradaError(
      'La imagen indicada no existe o ya fue eliminada.',
    );
  }

  const archivada = await deps.archivarImagenGaleriaSoftDeleteBd(env, {
    negocioId: auth.negocioId,
    imagenId: imagen.id,
    eliminadoElIso: ahora.toISOString(),
  });

  if (!archivada) {
    throw new GaleriaNoEncontradaError(
      'La imagen indicada ya había sido eliminada.',
    );
  }

  let eliminadoStorage = false;
  if (esRutaStorageEliminable(imagen.ruta_storage)) {
    try {
      await deps.eliminarArchivoGaleriaStorage(env, imagen.ruta_storage.trim());
      eliminadoStorage = true;
    } catch (storageErr) {
      console.error(
        '[galeriaAdminService] Error controlado al eliminar objeto físico de Storage:',
        storageErr,
      );
    }
  }

  const [maxFotos, imagenesRestantes] = await Promise.all([
    deps.obtenerCupoMaxFotosGaleriaNegocio(env, auth.negocioId),
    deps.listarImagenesGaleriaAdmin(env, auth.negocioId),
  ]);

  return {
    eliminada_id: imagen.id,
    eliminado_storage: eliminadoStorage,
    total_activas: imagenesRestantes.length,
    max_fotos_galeria: maxFotos ?? 10,
  };
}
