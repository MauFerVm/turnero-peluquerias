import type { RolUsuario } from '../../../shared/schemas/auth';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface UsuarioAuthRecord {
  id: string;
  negocio_id: string | null;
  nombre: string;
  apellido: string;
  correo: string;
  contrasena_hash: string;
  rol: RolUsuario;
  es_peluquero: boolean;
  activo: boolean;
}

export type UsuarioSinHashRecord = Omit<UsuarioAuthRecord, 'contrasena_hash'>;

const USUARIO_AUTH_COLUMNS = [
  'id',
  'negocio_id',
  'nombre',
  'apellido',
  'correo',
  'contrasena_hash',
  'rol',
  'es_peluquero',
  'activo',
].join(', ');

const USUARIO_PUBLICO_COLUMNS = [
  'id',
  'negocio_id',
  'nombre',
  'apellido',
  'correo',
  'rol',
  'es_peluquero',
  'activo',
].join(', ');

function escaparPatronExactoIlike(valor: string): string {
  return valor.replace(/[\\%_]/g, '\\$&');
}

/**
 * Busca un usuario no eliminado (`eliminado_el IS NULL`) por correo normalizado.
 * Usa coincidencia case-insensitive escapando comodines para respetar el índice
 * único `uq_usuarios_correo_activo` sobre `lower(correo)`.
 */
export async function buscarUsuarioActivoPorCorreo(
  env: SupabaseEnv,
  correo: string,
): Promise<UsuarioAuthRecord | null> {
  const supabase = getSupabaseAdminClient(env);
  const correoNormalizado = correo.trim().toLowerCase();

  const { data, error } = await supabase
    .from('usuarios')
    .select(USUARIO_AUTH_COLUMNS)
    .ilike('correo', escaparPatronExactoIlike(correoNormalizado))
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar usuario por correo: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  const record = data as unknown as UsuarioAuthRecord;
  if (record.correo.trim().toLowerCase() !== correoNormalizado) {
    return null;
  }

  return record;
}

/**
 * Busca un usuario no eliminado (`eliminado_el IS NULL`) por su ID (sin traer `contrasena_hash`).
 */
export async function buscarUsuarioPorId(
  env: SupabaseEnv,
  usuarioId: string,
): Promise<UsuarioSinHashRecord | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select(USUARIO_PUBLICO_COLUMNS)
    .eq('id', usuarioId)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar usuario por ID: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as unknown as UsuarioSinHashRecord;
}

/**
 * Lista los IDs de todos los usuarios activos y no eliminados del negocio
 * que atienden turnos (`es_peluquero = true`, incluyendo al `admin` mixto).
 */
export async function listarIdsPeluquerosActivosPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<string[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select('id')
    .eq('negocio_id', negocioId)
    .eq('es_peluquero', true)
    .eq('activo', true)
    .is('eliminado_el', null);

  if (error) {
    throw new Error(`Error al listar peluqueros activos del negocio: ${error.message}`);
  }

  return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
}
