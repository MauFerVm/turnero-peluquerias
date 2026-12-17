import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

/**
 * Crea un cliente de Supabase exclusivo para uso en el backend serverless
 * (Cloudflare Pages Functions), sin persistencia de sesión en memoria.
 */
export function getSupabaseAdminClient(env: SupabaseEnv): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'Faltan variables de entorno requeridas: SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY.',
    );
  }

  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
