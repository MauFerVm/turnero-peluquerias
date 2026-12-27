import type { FotoGaleriaPublicaItem } from '../../../shared/schemas/negocio';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

interface GaleriaImagenPublicaRaw {
  id: string;
  url_publica: string;
  descripcion: string | null;
  orden: number | string;
}

/**
 * Lista en modo solo lectura las fotos activas (`eliminado_el IS NULL`) de la galería
 * pública del local, sin exponer rutas internas de Storage (`ruta_storage`).
 */
export async function listarGaleriaPublicaPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
  limite: number,
): Promise<FotoGaleriaPublicaItem[]> {
  const topeSeguro = Math.max(1, Math.min(50, Number(limite) || 10));
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('galeria_imagenes')
    .select('id, url_publica, descripcion, orden')
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .order('orden', { ascending: true })
    .order('creado_el', { ascending: true })
    .limit(topeSeguro);

  if (error) {
    throw new Error(`Error al consultar galería pública del local: ${error.message}`);
  }

  return ((data ?? []) as unknown as GaleriaImagenPublicaRaw[]).map((row) => ({
    id: row.id,
    url_publica: row.url_publica,
    descripcion: row.descripcion ?? null,
    orden: Number(row.orden) || 0,
  }));
}
