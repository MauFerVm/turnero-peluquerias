import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

/**
 * Obtiene la configuración base de la plataforma desde `configuracion_plataforma`.
 * Usa select('*') + limit(1) para mantenerse agnóstico a columnas exactas y
 * devolver los valores base existentes en la base de datos.
 */
export async function obtenerConfiguracionPlataforma(
  env: SupabaseEnv,
): Promise<Record<string, unknown> | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('configuracion_plataforma')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al leer configuracion_plataforma: ${error.message}`);
  }

  return (data as Record<string, unknown> | null) ?? null;
}
