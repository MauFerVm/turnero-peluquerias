import { normalizarHoraMinuto } from '../../../shared/schemas/horarios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface ExcepcionAgendaRow {
  id: string;
  negocio_id: string;
  peluquero_id: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string | null;
  hora_fin: string | null;
  motivo: string | null;
  creado_el: string;
}

const EXCEPCION_SELECT_COLUMNS = [
  'id',
  'negocio_id',
  'peluquero_id',
  'fecha_inicio',
  'fecha_fin',
  'hora_inicio',
  'hora_fin',
  'motivo',
  'creado_el',
].join(', ');

function mapearExcepcionRow(raw: ExcepcionAgendaRow): ExcepcionAgendaRow {
  return {
    id: raw.id,
    negocio_id: raw.negocio_id,
    peluquero_id: raw.peluquero_id ?? null,
    fecha_inicio: raw.fecha_inicio,
    fecha_fin: raw.fecha_fin,
    hora_inicio: raw.hora_inicio ? normalizarHoraMinuto(raw.hora_inicio) : null,
    hora_fin: raw.hora_fin ? normalizarHoraMinuto(raw.hora_fin) : null,
    motivo: raw.motivo ?? null,
    creado_el: raw.creado_el,
  };
}

export async function listarExcepcionesAgendaActivas(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroFiltro?: 'global' | string;
    desdeFecha?: string;
  },
): Promise<ExcepcionAgendaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  let query = supabase
    .from('excepciones_agenda')
    .select(EXCEPCION_SELECT_COLUMNS)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null);

  if (params.peluqueroFiltro === 'global') {
    query = query.is('peluquero_id', null);
  } else if (params.peluqueroFiltro) {
    query = query.eq('peluquero_id', params.peluqueroFiltro);
  }

  if (params.desdeFecha) {
    query = query.gte('fecha_fin', params.desdeFecha);
  }

  const { data, error } = await query
    .order('fecha_inicio', { ascending: true })
    .order('hora_inicio', { ascending: true, nullsFirst: true });

  if (error) {
    throw new Error(`Error al consultar excepciones de agenda: ${error.message}`);
  }

  return ((data ?? []) as unknown as ExcepcionAgendaRow[]).map(mapearExcepcionRow);
}

export async function listarExcepcionesEnRangoFechas(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    fechaInicio: string;
    fechaFin: string;
  },
): Promise<ExcepcionAgendaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('excepciones_agenda')
    .select(EXCEPCION_SELECT_COLUMNS)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .lte('fecha_inicio', params.fechaFin)
    .gte('fecha_fin', params.fechaInicio)
    .order('fecha_inicio', { ascending: true })
    .order('hora_inicio', { ascending: true, nullsFirst: true });

  if (error) {
    throw new Error(
      `Error al verificar excepciones existentes: ${error.message}`,
    );
  }

  return ((data ?? []) as unknown as ExcepcionAgendaRow[]).map(mapearExcepcionRow);
}

export async function buscarExcepcionActivaPorId(
  env: SupabaseEnv,
  negocioId: string,
  excepcionId: string,
): Promise<ExcepcionAgendaRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('excepciones_agenda')
    .select(EXCEPCION_SELECT_COLUMNS)
    .eq('id', excepcionId)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al buscar excepción de agenda: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return mapearExcepcionRow(data as unknown as ExcepcionAgendaRow);
}

export async function insertarExcepcionAgenda(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string | null;
    fechaInicio: string;
    fechaFin: string;
    horaInicio: string | null;
    horaFin: string | null;
    motivo: string | null;
  },
): Promise<ExcepcionAgendaRow> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('excepciones_agenda')
    .insert({
      negocio_id: params.negocioId,
      peluquero_id: params.peluqueroId,
      fecha_inicio: params.fechaInicio,
      fecha_fin: params.fechaFin,
      hora_inicio: params.horaInicio,
      hora_fin: params.horaFin,
      motivo: params.motivo,
    })
    .select(EXCEPCION_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Error al crear excepción de agenda: ${error?.message ?? 'Sin respuesta'}`,
    );
  }

  return mapearExcepcionRow(data as unknown as ExcepcionAgendaRow);
}

export async function archivarExcepcionSoftDelete(
  env: SupabaseEnv,
  negocioId: string,
  excepcionId: string,
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);

  const { error } = await supabase
    .from('excepciones_agenda')
    .update({ eliminado_el: new Date().toISOString() })
    .eq('id', excepcionId)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null);

  if (error) {
    throw new Error(`Error al levantar excepción de agenda: ${error.message}`);
  }
}

/** Compensación interna si falla la cancelación de turnos inmediatamente después de insertar. */
export async function eliminarExcepcionFisicaCompensacion(
  env: SupabaseEnv,
  negocioId: string,
  excepcionId: string,
): Promise<void> {
  const supabase = getSupabaseAdminClient(env);
  await supabase
    .from('excepciones_agenda')
    .delete()
    .eq('id', excepcionId)
    .eq('negocio_id', negocioId);
}
