import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface ClienteNegocioRow {
  id: string;
  negocio_id: string;
  nombre: string;
  apellido: string;
  correo: string;
  celular: string;
  actualizado_el: string;
}

const CLIENTE_SELECT_COLUMNS = [
  'id',
  'negocio_id',
  'nombre',
  'apellido',
  'correo',
  'celular',
  'actualizado_el',
].join(', ');

function escaparPatronLikeExacto(texto: string): string {
  return texto.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Busca clientes activos (`eliminado_el IS NULL`) del negocio que coincidan por
 * `lower(correo)` O por `celular`, ejecutando dos consultas parametrizadas en paralelo
 * (evitando interpolación de cadenas dentro de `.or(...)`).
 */
export async function buscarClientesActivosPorCorreoOCelular(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    correo: string;
    celular: string;
  },
): Promise<ClienteNegocioRow[]> {
  const supabase = getSupabaseAdminClient(env);
  const correoNormalizado = params.correo.trim().toLowerCase();

  const [porCorreoRes, porCelularRes] = await Promise.all([
    supabase
      .from('clientes')
      .select(CLIENTE_SELECT_COLUMNS)
      .eq('negocio_id', params.negocioId)
      .is('eliminado_el', null)
      .ilike('correo', escaparPatronLikeExacto(correoNormalizado))
      .order('actualizado_el', { ascending: false }),
    supabase
      .from('clientes')
      .select(CLIENTE_SELECT_COLUMNS)
      .eq('negocio_id', params.negocioId)
      .is('eliminado_el', null)
      .eq('celular', params.celular)
      .order('actualizado_el', { ascending: false }),
  ]);

  if (porCorreoRes.error) {
    throw new Error(
      `Error al consultar clientes por correo: ${porCorreoRes.error.message}`,
    );
  }
  if (porCelularRes.error) {
    throw new Error(
      `Error al consultar clientes por celular: ${porCelularRes.error.message}`,
    );
  }

  const mapaUnicos = new Map<string, ClienteNegocioRow>();
  for (const fila of [
    ...((porCorreoRes.data ?? []) as unknown as ClienteNegocioRow[]),
    ...((porCelularRes.data ?? []) as unknown as ClienteNegocioRow[]),
  ]) {
    if (!mapaUnicos.has(fila.id)) {
      mapaUnicos.set(fila.id, fila);
    }
  }

  return [...mapaUnicos.values()].sort((a, b) =>
    b.actualizado_el.localeCompare(a.actualizado_el),
  );
}

export async function insertarClienteNegocio(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    nombre: string;
    apellido: string;
    correo: string;
    celular: string;
  },
): Promise<ClienteNegocioRow> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('clientes')
    .insert({
      negocio_id: params.negocioId,
      nombre: params.nombre,
      apellido: params.apellido,
      correo: params.correo.trim().toLowerCase(),
      celular: params.celular,
    })
    .select(CLIENTE_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Error al registrar cliente: ${error?.message ?? 'Sin respuesta'}`,
    );
  }

  return data as unknown as ClienteNegocioRow;
}

export async function actualizarContactoClientePorId(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    clienteId: string;
    correo?: string;
    celular?: string;
  },
): Promise<ClienteNegocioRow> {
  const supabase = getSupabaseAdminClient(env);
  const patch: Record<string, string> = {};

  if (params.correo !== undefined) {
    patch.correo = params.correo.trim().toLowerCase();
  }
  if (params.celular !== undefined) {
    patch.celular = params.celular;
  }

  const { data, error } = await supabase
    .from('clientes')
    .update(patch)
    .eq('id', params.clienteId)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .select(CLIENTE_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Error al actualizar datos de contacto del cliente: ${error?.message ?? 'Sin respuesta'}`,
    );
  }

  return data as unknown as ClienteNegocioRow;
}
