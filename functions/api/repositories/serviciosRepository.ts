import type {
  ActualizarServicioInput,
  CrearServicioInput,
  ServicioItem,
} from '../../../shared/schemas/servicios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

interface ServicioRowRaw {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number | string;
  precio_actual: number | string;
  activo: boolean;
  creado_el: string;
  actualizado_el: string;
}

const SERVICIO_SELECT_COLUMNS = [
  'id',
  'nombre',
  'descripcion',
  'duracion_minutos',
  'precio_actual',
  'activo',
  'creado_el',
  'actualizado_el',
].join(', ');

function normalizarServicioRow(row: ServicioRowRaw): ServicioItem {
  return {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion,
    duracion_minutos: Number(row.duracion_minutos),
    precio_actual: Number(row.precio_actual),
    activo: Boolean(row.activo),
    creado_el: row.creado_el,
    actualizado_el: row.actualizado_el,
  };
}

export async function listarServiciosPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<ServicioItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('servicios')
    .select(SERVICIO_SELECT_COLUMNS)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .order('activo', { ascending: false })
    .order('nombre', { ascending: true });

  if (error) {
    throw new Error(`Error al listar servicios: ${error.message}`);
  }

  return ((data ?? []) as unknown as ServicioRowRaw[]).map(normalizarServicioRow);
}

export async function insertarServicio(
  env: SupabaseEnv,
  negocioId: string,
  input: CrearServicioInput,
): Promise<ServicioItem> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('servicios')
    .insert({
      negocio_id: negocioId,
      nombre: input.nombre,
      descripcion: input.descripcion,
      duracion_minutos: input.duracion_minutos,
      precio_actual: input.precio_actual,
      activo: input.activo,
    })
    .select(SERVICIO_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Error al crear servicio: ${error?.message ?? 'Sin respuesta de base de datos'}`,
    );
  }

  return normalizarServicioRow(data as unknown as ServicioRowRaw);
}

export async function vincularServicioAPeluquero(
  env: SupabaseEnv,
  negocioId: string,
  peluqueroId: string,
  servicioId: string,
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);

  const { error } = await supabase.from('peluquero_servicios').upsert(
    {
      negocio_id: negocioId,
      peluquero_id: peluqueroId,
      servicio_id: servicioId,
    },
    {
      onConflict: 'peluquero_id,servicio_id',
      ignoreDuplicates: true,
    },
  );

  if (error) {
    throw new Error(
      `Error al vincular servicio con peluquero activo: ${error.message}`,
    );
  }
}

export async function actualizarServicioPorId(
  env: SupabaseEnv,
  negocioId: string,
  servicioId: string,
  patch: ActualizarServicioInput,
): Promise<ServicioItem | null> {
  const supabase = getSupabaseAdminClient(env);

  const camposActualizar: Record<string, unknown> = {};
  if (patch.nombre !== undefined) {
    camposActualizar.nombre = patch.nombre;
  }
  if (patch.descripcion !== undefined) {
    camposActualizar.descripcion = patch.descripcion;
  }
  if (patch.duracion_minutos !== undefined) {
    camposActualizar.duracion_minutos = patch.duracion_minutos;
  }
  if (patch.precio_actual !== undefined) {
    camposActualizar.precio_actual = patch.precio_actual;
  }
  if (patch.activo !== undefined) {
    camposActualizar.activo = patch.activo;
  }

  const { data, error } = await supabase
    .from('servicios')
    .update(camposActualizar)
    .eq('id', servicioId)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .select(SERVICIO_SELECT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al actualizar servicio: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return normalizarServicioRow(data as unknown as ServicioRowRaw);
}

export async function eliminarServicioSoftDelete(
  env: SupabaseEnv,
  negocioId: string,
  servicioId: string,
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('servicios')
    .update({
      eliminado_el: new Date().toISOString(),
    })
    .eq('id', servicioId)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al eliminar servicio: ${error.message}`);
  }

  return Boolean(data);
}
