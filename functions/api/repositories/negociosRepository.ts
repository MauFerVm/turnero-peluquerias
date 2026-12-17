import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';
import type { NegocioTenant } from '../types';

const TENANT_SELECT_COLUMNS = [
  'id',
  'nombre_comercial',
  'subdominio_prueba',
  'dominio_personalizado',
  'clave_config_estatica',
  'direccion',
  'url_google_maps',
  'whatsapp',
  'instagram',
  'facebook',
  'correo_contacto',
  'margen_cancelacion_horas',
  'max_fotos_galeria',
  'max_turnos_activos_cliente',
  'estado_suscripcion',
].join(', ');

/**
 * Busca un negocio por su host exacto contra `dominio_personalizado` o `subdominio_prueba`.
 * Usa consultas filtradas independientes en vez de concatenar texto en `.or()` para evitar
 * problemas de parsing/inyección con caracteres especiales en headers HTTP.
 */
export async function buscarNegocioPorHost(
  env: SupabaseEnv,
  hostSinPuerto: string,
): Promise<NegocioTenant | null> {
  const supabase = getSupabaseAdminClient(env);
  const hostNormalizado = hostSinPuerto.trim().toLowerCase();

  // 1) Coincidencia exacta por dominio_personalizado
  const porDominio = await supabase
    .from('negocios')
    .select(TENANT_SELECT_COLUMNS)
    .eq('dominio_personalizado', hostNormalizado)
    .limit(1)
    .maybeSingle();

  if (porDominio.error) {
    throw new Error(`Error al buscar negocio por dominio_personalizado: ${porDominio.error.message}`);
  }

  if (porDominio.data) {
    return porDominio.data as unknown as NegocioTenant;
  }

  // 2) Coincidencia exacta por subdominio_prueba
  const porSubdominio = await supabase
    .from('negocios')
    .select(TENANT_SELECT_COLUMNS)
    .eq('subdominio_prueba', hostNormalizado)
    .limit(1)
    .maybeSingle();

  if (porSubdominio.error) {
    throw new Error(`Error al buscar negocio por subdominio_prueba: ${porSubdominio.error.message}`);
  }

  if (porSubdominio.data) {
    return porSubdominio.data as unknown as NegocioTenant;
  }

  return null;
}
