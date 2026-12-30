import type { EstadoTurno } from '../../../shared/estadoTurno';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface TurnoEstadisticaRow {
  id: string;
  peluquero_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number;
  estado: EstadoTurno;
  es_sin_reserva: boolean;
}

export interface ProfesionalEstadisticaRow {
  id: string;
  nombre: string;
  apellido: string;
  es_peluquero: boolean;
  activo: boolean;
  eliminado_el: string | null;
}

interface TurnoEstadisticaRaw {
  id: string;
  peluquero_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number | string;
  estado: EstadoTurno;
  es_sin_reserva: boolean;
}

/**
 * Lee exclusivamente `turnos.precio_historico` (sin consultar jamás `servicios.precio_actual`)
 * dentro del rango UTC indicado, filtrando `negocio_id` y `eliminado_el IS NULL`.
 */
export async function listarTurnosEstadisticasEnRangoUtc(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    rangoInicioUtcIso: string;
    rangoFinExclusivoUtcIso: string;
    peluqueroId?: string | null;
  },
): Promise<TurnoEstadisticaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  let query = supabase
    .from('turnos')
    .select(
      'id, peluquero_id, fecha_hora_inicio, fecha_hora_fin, precio_historico, estado, es_sin_reserva',
    )
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .gte('fecha_hora_inicio', params.rangoInicioUtcIso)
    .lt('fecha_hora_inicio', params.rangoFinExclusivoUtcIso);

  if (params.peluqueroId) {
    query = query.eq('peluquero_id', params.peluqueroId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(
      `Error al consultar turnos para estadísticas: ${error.message}`,
    );
  }

  return ((data ?? []) as unknown as TurnoEstadisticaRaw[]).map((row) => ({
    id: row.id,
    peluquero_id: row.peluquero_id,
    fecha_hora_inicio: row.fecha_hora_inicio,
    fecha_hora_fin: row.fecha_hora_fin,
    precio_historico: Number(row.precio_historico),
    estado: row.estado,
    es_sin_reserva: Boolean(row.es_sin_reserva),
  }));
}

/**
 * Obtiene los usuarios del negocio (incluyendo inactivos o archivados si registraron turnos
 * históricos en el período) para construir el desglose por profesional del `admin`
 * garantizando que la suma por profesional coincida exactamente con el total del local.
 */
export async function listarProfesionalesParaEstadisticasNegocio(
  env: SupabaseEnv,
  negocioId: string,
): Promise<ProfesionalEstadisticaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('usuarios')
    .select('id, nombre, apellido, es_peluquero, activo, eliminado_el')
    .eq('negocio_id', negocioId)
    .order('nombre', { ascending: true })
    .order('apellido', { ascending: true });

  if (error) {
    throw new Error(
      `Error al consultar profesionales para estadísticas: ${error.message}`,
    );
  }

  return ((data ?? []) as unknown as ProfesionalEstadisticaRow[]).map((u) => ({
    id: u.id,
    nombre: u.nombre,
    apellido: u.apellido,
    es_peluquero: Boolean(u.es_peluquero),
    activo: Boolean(u.activo) && u.eliminado_el === null,
    eliminado_el: u.eliminado_el ?? null,
  }));
}
