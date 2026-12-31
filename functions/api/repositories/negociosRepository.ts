import type { ActualizarNegocioInput } from '../../../shared/schemas/negocio';
import type { NegocioTenant } from '../types';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

const TENANT_SELECT_COLUMNS = [
  'id',
  'plantilla_landing',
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
  'foto_portada_url',
  'sobre_nosotros',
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

export async function obtenerNegocioActivoPorId(
  env: SupabaseEnv,
  negocioId: string,
): Promise<NegocioTenant | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('negocios')
    .select(TENANT_SELECT_COLUMNS)
    .eq('id', negocioId)
    .neq('estado_suscripcion', 'baja')
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar datos del negocio: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as unknown as NegocioTenant;
}

export async function actualizarDatosNegocioPorId(
  env: SupabaseEnv,
  negocioId: string,
  patch: ActualizarNegocioInput,
): Promise<NegocioTenant | null> {
  const supabase = getSupabaseAdminClient(env);

  const camposActualizar: Record<string, unknown> = {};
  if (patch.direccion !== undefined) {
    camposActualizar.direccion = patch.direccion;
  }
  if (patch.url_google_maps !== undefined) {
    camposActualizar.url_google_maps = patch.url_google_maps;
  }
  if (patch.whatsapp !== undefined) {
    camposActualizar.whatsapp = patch.whatsapp;
  }
  if (patch.instagram !== undefined) {
    camposActualizar.instagram = patch.instagram;
  }
  if (patch.facebook !== undefined) {
    camposActualizar.facebook = patch.facebook;
  }
  if (patch.correo_contacto !== undefined) {
    camposActualizar.correo_contacto = patch.correo_contacto;
  }
  if (patch.foto_portada_url !== undefined) {
    camposActualizar.foto_portada_url = patch.foto_portada_url;
  }
  if (patch.sobre_nosotros !== undefined) {
    camposActualizar.sobre_nosotros = patch.sobre_nosotros;
  }
  if (patch.margen_cancelacion_horas !== undefined) {
    camposActualizar.margen_cancelacion_horas = patch.margen_cancelacion_horas;
  }

  const { data, error } = await supabase
    .from('negocios')
    .update(camposActualizar)
    .eq('id', negocioId)
    .neq('estado_suscripcion', 'baja')
    .select(TENANT_SELECT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al actualizar datos del negocio: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as unknown as NegocioTenant;
}
