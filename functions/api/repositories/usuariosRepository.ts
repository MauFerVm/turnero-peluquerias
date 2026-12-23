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
 * Lista los usuarios activos y no eliminados del negocio que atienden turnos
 * (`es_peluquero = true`, incluyendo al `admin` mixto), con su nombre básico.
 */
export async function listarPeluquerosActivosResumenPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<Array<{ id: string; nombre: string; apellido: string }>> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select('id, nombre, apellido')
    .eq('negocio_id', negocioId)
    .eq('es_peluquero', true)
    .eq('activo', true)
    .is('eliminado_el', null)
    .order('rol', { ascending: true })
    .order('nombre', { ascending: true });

  if (error) {
    throw new Error(
      `Error al listar peluqueros activos del negocio: ${error.message}`,
    );
  }

  return (data ?? []) as Array<{ id: string; nombre: string; apellido: string }>;
}

/**
 * Lista los IDs de todos los usuarios activos y no eliminados del negocio
 * que atienden turnos (`es_peluquero = true`, incluyendo al `admin` mixto).
 */
export async function listarIdsPeluquerosActivosPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<string[]> {
  const activos = await listarPeluquerosActivosResumenPorNegocio(env, negocioId);
  return activos.map((row) => row.id);
}

export interface MiembroEquipoRow {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: 'admin' | 'peluquero';
  es_peluquero: boolean;
  activo: boolean;
  creado_el: string;
  actualizado_el: string;
}

const MIEMBRO_EQUIPO_COLUMNS = [
  'id',
  'nombre',
  'apellido',
  'correo',
  'rol',
  'es_peluquero',
  'activo',
  'creado_el',
  'actualizado_el',
].join(', ');

export class CorreoUsuarioDuplicadoError extends Error {
  constructor() {
    super('Ya existe un usuario activo registrado con ese correo electrónico.');
    this.name = 'CorreoUsuarioDuplicadoError';
  }
}

export async function listarMiembrosEquipoPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<MiembroEquipoRow[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select(MIEMBRO_EQUIPO_COLUMNS)
    .eq('negocio_id', negocioId)
    .in('rol', ['admin', 'peluquero'])
    .is('eliminado_el', null)
    .order('rol', { ascending: true })
    .order('activo', { ascending: false })
    .order('nombre', { ascending: true });

  if (error) {
    throw new Error(`Error al listar equipo del negocio: ${error.message}`);
  }

  return (data ?? []) as unknown as MiembroEquipoRow[];
}

export async function buscarMiembroEquipoPorId(
  env: SupabaseEnv,
  negocioId: string,
  miembroId: string,
): Promise<MiembroEquipoRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select(MIEMBRO_EQUIPO_COLUMNS)
    .eq('id', miembroId)
    .eq('negocio_id', negocioId)
    .in('rol', ['admin', 'peluquero'])
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar integrante del equipo: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as unknown as MiembroEquipoRow;
}

export async function existeCorreoActivoEnUsuarios(
  env: SupabaseEnv,
  correo: string,
  excluirUsuarioId?: string,
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);
  const correoNormalizado = correo.trim().toLowerCase();

  let query = supabase
    .from('usuarios')
    .select('id, correo')
    .ilike('correo', escaparPatronExactoIlike(correoNormalizado))
    .is('eliminado_el', null);

  if (excluirUsuarioId) {
    query = query.neq('id', excluirUsuarioId);
  }

  const { data, error } = await query.limit(5);

  if (error) {
    throw new Error(`Error al verificar disponibilidad de correo: ${error.message}`);
  }

  const rows = (data ?? []) as Array<{ id: string; correo: string }>;
  return rows.some((r) => r.correo.trim().toLowerCase() === correoNormalizado);
}

export async function insertarPeluqueroNegocio(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    nombre: string;
    apellido: string;
    correo: string;
    contrasenaHash: string;
    activo: boolean;
  },
): Promise<MiembroEquipoRow> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .insert({
      negocio_id: params.negocioId,
      nombre: params.nombre,
      apellido: params.apellido,
      correo: params.correo.trim().toLowerCase(),
      contrasena_hash: params.contrasenaHash,
      rol: 'peluquero',
      es_peluquero: true,
      activo: params.activo,
    })
    .select(MIEMBRO_EQUIPO_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new CorreoUsuarioDuplicadoError();
    }
    throw new Error(`Error al crear peluquero: ${error.message}`);
  }

  if (!data) {
    throw new Error('Sin respuesta al crear peluquero.');
  }

  return data as unknown as MiembroEquipoRow;
}

export async function actualizarMiembroEquipoPorId(
  env: SupabaseEnv,
  negocioId: string,
  miembroId: string,
  patch: {
    nombre?: string;
    apellido?: string;
    correo?: string;
    contrasena_hash?: string;
    activo?: boolean;
    es_peluquero?: boolean;
  },
): Promise<MiembroEquipoRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const camposActualizar: Record<string, unknown> = {};
  if (patch.nombre !== undefined) {
    camposActualizar.nombre = patch.nombre;
  }
  if (patch.apellido !== undefined) {
    camposActualizar.apellido = patch.apellido;
  }
  if (patch.correo !== undefined) {
    camposActualizar.correo = patch.correo.trim().toLowerCase();
  }
  if (patch.contrasena_hash !== undefined) {
    camposActualizar.contrasena_hash = patch.contrasena_hash;
  }
  if (patch.activo !== undefined) {
    camposActualizar.activo = patch.activo;
  }
  if (patch.es_peluquero !== undefined) {
    camposActualizar.es_peluquero = patch.es_peluquero;
  }

  const { data, error } = await supabase
    .from('usuarios')
    .update(camposActualizar)
    .eq('id', miembroId)
    .eq('negocio_id', negocioId)
    .in('rol', ['admin', 'peluquero'])
    .is('eliminado_el', null)
    .select(MIEMBRO_EQUIPO_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      throw new CorreoUsuarioDuplicadoError();
    }
    throw new Error(`Error al actualizar integrante del equipo: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as unknown as MiembroEquipoRow;
}

export async function eliminarPeluqueroSoftDelete(
  env: SupabaseEnv,
  negocioId: string,
  peluqueroId: string,
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .update({
      eliminado_el: new Date().toISOString(),
      activo: false,
    })
    .eq('id', peluqueroId)
    .eq('negocio_id', negocioId)
    .eq('rol', 'peluquero')
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al eliminar peluquero: ${error.message}`);
  }

  return Boolean(data);
}
