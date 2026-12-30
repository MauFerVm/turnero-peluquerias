import {
  GALERIA_STORAGE_BUCKET,
  type GaleriaImagenAdminItem,
  type MimeImagenGaleria,
} from '../../../shared/schemas/galeria';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

interface GaleriaImagenRowRaw {
  id: string;
  url_publica: string;
  ruta_storage: string;
  descripcion: string | null;
  orden: number | string;
  creado_el: string;
}

const GALERIA_ADMIN_COLUMNS =
  'id, url_publica, ruta_storage, descripcion, orden, creado_el';

function mapearGaleriaImagenRow(row: GaleriaImagenRowRaw): GaleriaImagenAdminItem {
  return {
    id: row.id,
    url_publica: row.url_publica,
    ruta_storage: row.ruta_storage,
    descripcion: row.descripcion ?? null,
    orden: Number(row.orden) || 0,
    creado_el: row.creado_el,
  };
}

export async function obtenerCupoMaxFotosGaleriaNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<number | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('negocios')
    .select('max_fotos_galeria')
    .eq('id', negocioId)
    .neq('estado_suscripcion', 'baja')
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Error al consultar cupo de galería del negocio: ${error.message}`,
    );
  }

  if (!data) {
    return null;
  }

  const fila = data as { max_fotos_galeria: number | string };
  return Math.max(1, Number(fila.max_fotos_galeria) || 10);
}

export async function listarImagenesGaleriaAdmin(
  env: SupabaseEnv,
  negocioId: string,
): Promise<GaleriaImagenAdminItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .select(GALERIA_ADMIN_COLUMNS)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .order('orden', { ascending: true })
    .order('creado_el', { ascending: true });

  if (error) {
    throw new Error(
      `Error al listar imágenes de la galería: ${error.message}`,
    );
  }

  return ((data ?? []) as unknown as GaleriaImagenRowRaw[]).map(
    mapearGaleriaImagenRow,
  );
}

export async function buscarImagenGaleriaActivaPorId(
  env: SupabaseEnv,
  params: { negocioId: string; imagenId: string },
): Promise<GaleriaImagenAdminItem | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .select(GALERIA_ADMIN_COLUMNS)
    .eq('id', params.imagenId)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Error al consultar la imagen de galería: ${error.message}`,
    );
  }

  return data
    ? mapearGaleriaImagenRow(data as unknown as GaleriaImagenRowRaw)
    : null;
}

export async function subirArchivoGaleriaStorage(
  env: SupabaseEnv,
  params: {
    rutaStorage: string;
    bytes: Uint8Array;
    contentType: MimeImagenGaleria;
  },
): Promise<{ urlPublica: string }> {
  const supabase = getSupabaseAdminClient(env);

  const { error } = await supabase.storage
    .from(GALERIA_STORAGE_BUCKET)
    .upload(params.rutaStorage, params.bytes, {
      contentType: params.contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    throw new Error(
      `No se pudo subir la imagen a Storage (${GALERIA_STORAGE_BUCKET}): ${error.message}`,
    );
  }

  const { data: urlData } = supabase.storage
    .from(GALERIA_STORAGE_BUCKET)
    .getPublicUrl(params.rutaStorage);

  if (!urlData?.publicUrl) {
    throw new Error('No se pudo obtener la URL pública de la imagen subida.');
  }

  return { urlPublica: urlData.publicUrl };
}

export async function eliminarArchivoGaleriaStorage(
  env: SupabaseEnv,
  rutaStorage: string,
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);

  const { error } = await supabase.storage
    .from(GALERIA_STORAGE_BUCKET)
    .remove([rutaStorage]);

  if (error) {
    throw new Error(
      `Error al eliminar objeto de Storage (${rutaStorage}): ${error.message}`,
    );
  }
}

export async function insertarImagenGaleriaBd(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    urlPublica: string;
    rutaStorage: string;
    descripcion: string | null;
    orden: number;
  },
): Promise<GaleriaImagenAdminItem> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .insert({
      negocio_id: params.negocioId,
      url_publica: params.urlPublica,
      ruta_storage: params.rutaStorage,
      descripcion: params.descripcion,
      orden: params.orden,
    })
    .select(GALERIA_ADMIN_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Error al registrar la imagen en la base de datos: ${error?.message ?? 'Sin respuesta'}`,
    );
  }

  return mapearGaleriaImagenRow(data as unknown as GaleriaImagenRowRaw);
}

export async function actualizarDescripcionImagenGaleriaBd(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    imagenId: string;
    descripcion: string | null;
  },
): Promise<GaleriaImagenAdminItem | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .update({ descripcion: params.descripcion })
    .eq('id', params.imagenId)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .select(GALERIA_ADMIN_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Error al actualizar la descripción de la imagen: ${error.message}`,
    );
  }

  return data
    ? mapearGaleriaImagenRow(data as unknown as GaleriaImagenRowRaw)
    : null;
}

export async function actualizarOrdenSecuencialGaleriaBd(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    ordenIds: readonly string[];
  },
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);

  await Promise.all(
    params.ordenIds.map(async (imagenId, idx) => {
      const nuevoOrden = idx + 1;
      const { error } = await supabase
        .from('galeria_imagenes')
        .update({ orden: nuevoOrden })
        .eq('id', imagenId)
        .eq('negocio_id', params.negocioId)
        .is('eliminado_el', null);

      if (error) {
        throw new Error(
          `Error al actualizar el orden de la galería: ${error.message}`,
        );
      }
    }),
  );
}

export async function archivarImagenGaleriaSoftDeleteBd(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    imagenId: string;
    eliminadoElIso: string;
  },
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .update({ eliminado_el: params.eliminadoElIso })
    .eq('id', params.imagenId)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al eliminar la imagen de la galería: ${error.message}`);
  }

  return Boolean(data);
}
