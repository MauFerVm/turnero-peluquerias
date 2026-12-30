import type { EstadoTurno } from '../../../shared/estadoTurno';
import type {
  ClienteAgendaAdminItem,
  ServicioPasadaAgendaItem,
} from '../../../shared/schemas/agenda';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type { TurnoAgendaRow } from './agendaRepository';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';
import {
  esErrorSolapamientoTurnoPostgres,
  TurnoConcurrencia23P01Error,
} from './turnosPublicosRepository';

interface TurnoDetalleRaw {
  id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string | null;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number | string;
  duracion_minutos_historica: number | string;
  estado: EstadoTurno;
  es_sin_reserva: boolean;
  motivo_cancelacion: string | null;
}

const TURNO_DETALLE_COLUMNS =
  'id, peluquero_id, servicio_id, cliente_id, fecha_hora_inicio, fecha_hora_fin, precio_historico, duracion_minutos_historica, estado, es_sin_reserva, motivo_cancelacion';

/**
 * Obtiene los servicios activos del negocio junto con los IDs de profesionales activos
 * que los realizan, para poblar en 0 ms el modal de «+ Cliente de pasada».
 */
export async function listarServiciosPasadaPorNegocio(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluquerosActivosIds: ReadonlySet<string>;
    filtrarPeluqueroId?: string | null;
  },
): Promise<ServicioPasadaAgendaItem[]> {
  if (params.peluquerosActivosIds.size === 0) return [];
  const supabase = getSupabaseAdminClient(env);

  const [serviciosRes, relRes] = await Promise.all([
    supabase
      .from('servicios')
      .select('id, nombre, duracion_minutos, precio_actual')
      .eq('negocio_id', params.negocioId)
      .eq('activo', true)
      .is('eliminado_el', null)
      .order('nombre', { ascending: true }),
    supabase
      .from('peluquero_servicios')
      .select('peluquero_id, servicio_id')
      .eq('negocio_id', params.negocioId),
  ]);

  if (serviciosRes.error) {
    throw new Error(`Error al leer servicios para agenda: ${serviciosRes.error.message}`);
  }
  if (relRes.error) {
    throw new Error(`Error al leer especialidades para agenda: ${relRes.error.message}`);
  }

  const porServicio = new Map<string, string[]>();
  for (const rel of (relRes.data ?? []) as Array<{
    peluquero_id: string;
    servicio_id: string;
  }>) {
    if (!params.peluquerosActivosIds.has(rel.peluquero_id)) continue;
    if (params.filtrarPeluqueroId && rel.peluquero_id !== params.filtrarPeluqueroId) {
      continue;
    }
    const lista = porServicio.get(rel.servicio_id) ?? [];
    lista.push(rel.peluquero_id);
    porServicio.set(rel.servicio_id, lista);
  }

  return (
    (serviciosRes.data ?? []) as unknown as Array<{
      id: string;
      nombre: string;
      duracion_minutos: number | string;
      precio_actual: number | string;
    }>
  )
    .map((s) => ({
      id: s.id,
      nombre: s.nombre,
      duracion_minutos: Number(s.duracion_minutos),
      precio_actual: Number(s.precio_actual),
      peluqueros_habilitados_ids: porServicio.get(s.id) ?? [],
    }))
    .filter((s) => s.peluqueros_habilitados_ids.length > 0);
}

export async function buscarTurnoAgendaPorId(
  env: SupabaseEnv,
  params: { negocioId: string; turnoId: string },
): Promise<TurnoAgendaRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .select(TURNO_DETALLE_COLUMNS)
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al buscar el turno: ${error.message}`);
  }
  if (!data) return null;

  const raw = data as unknown as TurnoDetalleRaw;
  const [usuarioRes, servicioRes, clienteRes] = await Promise.all([
    supabase
      .from('usuarios')
      .select('id, nombre, apellido')
      .eq('negocio_id', params.negocioId)
      .eq('id', raw.peluquero_id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from('servicios')
      .select('id, nombre')
      .eq('negocio_id', params.negocioId)
      .eq('id', raw.servicio_id)
      .limit(1)
      .maybeSingle(),
    raw.cliente_id
      ? supabase
          .from('clientes')
          .select('id, nombre, apellido, correo, celular')
          .eq('negocio_id', params.negocioId)
          .eq('id', raw.cliente_id)
          .is('eliminado_el', null)
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (usuarioRes.error || servicioRes.error || clienteRes.error) {
    const detalle =
      usuarioRes.error?.message ??
      servicioRes.error?.message ??
      clienteRes.error?.message ??
      'Error desconocido';
    throw new Error(`Error al enriquecer datos del turno: ${detalle}`);
  }

  return {
    id: raw.id,
    peluquero_id: raw.peluquero_id,
    servicio_id: raw.servicio_id,
    cliente_id: raw.cliente_id ?? null,
    fecha_hora_inicio: raw.fecha_hora_inicio,
    fecha_hora_fin: raw.fecha_hora_fin,
    precio_historico: Number(raw.precio_historico),
    duracion_minutos_historica: Number(raw.duracion_minutos_historica),
    estado: raw.estado,
    es_sin_reserva: Boolean(raw.es_sin_reserva),
    motivo_cancelacion: raw.motivo_cancelacion ?? null,
    peluquero: (usuarioRes.data as PeluqueroActivoResumen | null) ?? {
      id: raw.peluquero_id,
      nombre: 'Profesional',
      apellido: '',
    },
    servicio: (servicioRes.data as { id: string; nombre: string } | null) ?? {
      id: raw.servicio_id,
      nombre: 'Servicio',
    },
    cliente: (clienteRes.data as ClienteAgendaAdminItem | null) ?? null,
  };
}

export async function actualizarEstadoAusenciaTurno(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoId: string;
    estadoEsperado: 'confirmado' | 'ausente';
    nuevoEstado: 'ausente' | 'confirmado';
  },
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .update({ estado: params.nuevoEstado })
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .eq('es_sin_reserva', false)
    .eq('estado', params.estadoEsperado)
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    if (esErrorSolapamientoTurnoPostgres(error)) {
      throw new TurnoConcurrencia23P01Error();
    }
    throw new Error(`Error al actualizar estado de asistencia: ${error.message}`);
  }
  return Boolean(data);
}

export async function cancelarTurnoWebPorPeluquero(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoId: string;
    motivoInterno: string | null;
    nuevoToken: string;
    ahoraIso: string;
  },
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .update({
      estado: 'cancelado_por_peluquero',
      motivo_cancelacion: params.motivoInterno,
      token_autogestion: params.nuevoToken,
      token_invalidado_el: params.ahoraIso,
    })
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .eq('es_sin_reserva', false)
    .eq('estado', 'confirmado')
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al cancelar turno por peluquero: ${error.message}`);
  }
  return Boolean(data);
}

export async function anularClientePasadaPorId(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoId: string;
    motivoInterno: string | null;
  },
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .update({
      estado: 'cancelado_por_peluquero',
      motivo_cancelacion: params.motivoInterno,
    })
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .eq('es_sin_reserva', true)
    .eq('estado', 'completado')
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al anular cliente de pasada: ${error.message}`);
  }
  return Boolean(data);
}

export interface TurnoSolapadoPasadaRow {
  id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado: 'confirmado' | 'completado';
  es_sin_reserva: boolean;
}

/**
 * Busca turnos del profesional que se solapen con `[ahoraIso, finPasadaIso)`:
 * - Reservas web en `estado = 'confirmado'`.
 * - Otros clientes de pasada en curso (`es_sin_reserva = true`, `estado = 'completado'`, `fecha_hora_fin > ahoraIso`).
 */
export async function listarTurnosSolapadosParaPasada(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string;
    ahoraIso: string;
    finPasadaIso: string;
  },
): Promise<TurnoSolapadoPasadaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .select('id, fecha_hora_inicio, fecha_hora_fin, estado, es_sin_reserva')
    .eq('negocio_id', params.negocioId)
    .eq('peluquero_id', params.peluqueroId)
    .in('estado', ['confirmado', 'completado'])
    .is('eliminado_el', null)
    .lt('fecha_hora_inicio', params.finPasadaIso)
    .gt('fecha_hora_fin', params.ahoraIso)
    .order('fecha_hora_inicio', { ascending: true });

  if (error) {
    throw new Error(`Error al verificar próximos turnos del profesional: ${error.message}`);
  }

  return ((data ?? []) as unknown as TurnoSolapadoPasadaRow[]).filter(
    (t) =>
      (t.estado === 'confirmado' && !t.es_sin_reserva) ||
      (t.estado === 'completado' && Boolean(t.es_sin_reserva)),
  );
}

export async function insertarClientePasadaCompletado(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string;
    servicioId: string;
    fechaHoraInicioIso: string;
    fechaHoraFinIso: string;
    precioHistorico: number;
    duracionMinutosHistorica: number;
  },
): Promise<{ id: string }> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .insert({
      negocio_id: params.negocioId,
      peluquero_id: params.peluqueroId,
      servicio_id: params.servicioId,
      cliente_id: null,
      fecha_hora_inicio: params.fechaHoraInicioIso,
      fecha_hora_fin: params.fechaHoraFinIso,
      precio_historico: params.precioHistorico,
      duracion_minutos_historica: params.duracionMinutosHistorica,
      estado: 'completado',
      es_sin_reserva: true,
      token_autogestion: null,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(
      `Error al registrar cliente de pasada: ${error?.message ?? 'Sin respuesta'}`,
    );
  }
  return data as { id: string };
}
