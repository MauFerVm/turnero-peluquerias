import type { ServicioPublicoItem } from '../../../shared/schemas/negocio';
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

const SERVICIO_SELECT_COLUMNS =
  'id, nombre, descripcion, duracion_minutos, precio_actual, activo, creado_el, actualizado_el';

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

/**
 * Lista en modo solo lectura los servicios activos (`activo = true`, `eliminado_el IS NULL`)
 * del negocio que tengan al menos 1 profesional activo (`es_peluquero = true`, `activo = true`,
 * `eliminado_el IS NULL`) asignado en `peluquero_servicios`.
 */
export async function listarServiciosPublicosActivosPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<ServicioPublicoItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const [serviciosRes, peluquerosRes, relacionesRes] = await Promise.all([
    supabase
      .from('servicios')
      .select('id, nombre, descripcion, duracion_minutos, precio_actual')
      .eq('negocio_id', negocioId)
      .eq('activo', true)
      .is('eliminado_el', null)
      .order('nombre', { ascending: true }),
    supabase
      .from('usuarios')
      .select('id')
      .eq('negocio_id', negocioId)
      .eq('es_peluquero', true)
      .eq('activo', true)
      .is('eliminado_el', null),
    supabase
      .from('peluquero_servicios')
      .select('peluquero_id, servicio_id')
      .eq('negocio_id', negocioId),
  ]);

  if (serviciosRes.error) {
    throw new Error(`Error al listar servicios públicos: ${serviciosRes.error.message}`);
  }
  if (peluquerosRes.error) {
    throw new Error(
      `Error al verificar profesionales activos de servicios: ${peluquerosRes.error.message}`,
    );
  }
  if (relacionesRes.error) {
    throw new Error(
      `Error al verificar asignaciones de servicios públicos: ${relacionesRes.error.message}`,
    );
  }

  const peluquerosActivosIds = new Set(
    ((peluquerosRes.data ?? []) as Array<{ id: string }>).map((p) => p.id),
  );
  if (peluquerosActivosIds.size === 0) return [];

  const serviciosConProfesionalActivo = new Set(
    ((relacionesRes.data ?? []) as PeluqueroServicioRelacion[])
      .filter((rel) => peluquerosActivosIds.has(rel.peluquero_id))
      .map((rel) => rel.servicio_id),
  );

  type ServicioPublicoRaw = Pick<
    ServicioRowRaw,
    'id' | 'nombre' | 'descripcion' | 'duracion_minutos' | 'precio_actual'
  >;

  return ((serviciosRes.data ?? []) as unknown as ServicioPublicoRaw[])
    .filter((row) => serviciosConProfesionalActivo.has(row.id))
    .map((row) => ({
      id: row.id,
      nombre: row.nombre,
      descripcion: row.descripcion ?? null,
      duracion_minutos: Number(row.duracion_minutos),
      precio_actual: Number(row.precio_actual),
    }));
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

export interface PeluqueroServicioRelacion {
  peluquero_id: string;
  servicio_id: string;
}

export async function listarEspecialidadesPorNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<PeluqueroServicioRelacion[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('peluquero_servicios')
    .select('peluquero_id, servicio_id')
    .eq('negocio_id', negocioId);

  if (error) {
    throw new Error(
      `Error al listar especialidades del equipo: ${error.message}`,
    );
  }

  return (data ?? []) as unknown as PeluqueroServicioRelacion[];
}

export async function listarEspecialidadesDePeluquero(
  env: SupabaseEnv,
  negocioId: string,
  peluqueroId: string,
): Promise<string[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('peluquero_servicios')
    .select('servicio_id')
    .eq('negocio_id', negocioId)
    .eq('peluquero_id', peluqueroId);

  if (error) {
    throw new Error(
      `Error al consultar servicios asignados al profesional: ${error.message}`,
    );
  }

  return ((data ?? []) as Array<{ servicio_id: string }>).map(
    (row) => row.servicio_id,
  );
}

export async function obtenerIdsServiciosExistentesDelNegocio(
  env: SupabaseEnv,
  negocioId: string,
  servicioIds: string[],
): Promise<Set<string>> {
  if (servicioIds.length === 0) {
    return new Set();
  }

  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('servicios')
    .select('id')
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .in('id', servicioIds);

  if (error) {
    throw new Error(
      `Error al validar pertenencia de servicios al negocio: ${error.message}`,
    );
  }

  return new Set(((data ?? []) as Array<{ id: string }>).map((row) => row.id));
}

export async function reemplazarServiciosDePeluquero(
  env: SupabaseEnv,
  negocioId: string,
  peluqueroId: string,
  nuevosServicioIds: string[],
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);
  const actuales = await listarEspecialidadesDePeluquero(
    env,
    negocioId,
    peluqueroId,
  );

  const nuevoSet = new Set(nuevosServicioIds);
  const actualSet = new Set(actuales);

  const idsEliminar = actuales.filter((id) => !nuevoSet.has(id));
  const idsAgregar = nuevosServicioIds.filter((id) => !actualSet.has(id));

  if (idsEliminar.length > 0) {
    const { error: deleteError } = await supabase
      .from('peluquero_servicios')
      .delete()
      .eq('negocio_id', negocioId)
      .eq('peluquero_id', peluqueroId)
      .in('servicio_id', idsEliminar);

    if (deleteError) {
      throw new Error(
        `Error al quitar especialidades del profesional: ${deleteError.message}`,
      );
    }
  }

  if (idsAgregar.length > 0) {
    const filasInsertar = idsAgregar.map((servicioId) => ({
      negocio_id: negocioId,
      peluquero_id: peluqueroId,
      servicio_id: servicioId,
    }));

    const { error: upsertError } = await supabase
      .from('peluquero_servicios')
      .upsert(filasInsertar, {
        onConflict: 'peluquero_id,servicio_id',
        ignoreDuplicates: true,
      });

    if (upsertError) {
      throw new Error(
        `Error al asignar especialidades al profesional: ${upsertError.message}`,
      );
    }
  }
}
