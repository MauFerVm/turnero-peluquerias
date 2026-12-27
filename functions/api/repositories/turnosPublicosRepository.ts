import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface TurnoInsertadoRow {
  id: string;
  negocio_id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number;
  duracion_minutos_historica: number;
  estado: 'confirmado';
  token_autogestion: string;
  creado_el: string;
}

interface TurnoInsertadoRaw {
  id: string;
  negocio_id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number | string;
  duracion_minutos_historica: number | string;
  estado: 'confirmado';
  token_autogestion: string;
  creado_el: string;
}

const TURNO_PUBLICO_SELECT_COLUMNS = [
  'id',
  'negocio_id',
  'peluquero_id',
  'servicio_id',
  'cliente_id',
  'fecha_hora_inicio',
  'fecha_hora_fin',
  'precio_historico',
  'duracion_minutos_historica',
  'estado',
  'token_autogestion',
  'creado_el',
].join(', ');

/**
 * Detecta la violación de exclusión GIST de PostgreSQL (`SQLSTATE 23P01` —
 * `excl_turnos_solapados_peluquero`) ante reservas concurrentes sobre el mismo tramo.
 */
export function esErrorSolapamientoTurnoPostgres(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const pgErr = err as {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
  if (pgErr.code === '23P01') {
    return true;
  }
  const texto = `${String(pgErr.message ?? '')} ${String(pgErr.details ?? '')}`;
  return texto.includes('excl_turnos_solapados_peluquero');
}

export class TurnoConcurrencia23P01Error extends Error {
  constructor() {
    super(
      'Otra persona acaba de reservar ese horario. Elegí otro turno disponible.',
    );
    this.name = 'TurnoConcurrencia23P01Error';
  }
}

/**
 * Cuenta la cantidad de turnos activos (`estado = 'confirmado'`, `eliminado_el IS NULL`
 * y `fecha_hora_fin > ahoraIso`) asociados a cualquiera de los `clienteIds` del negocio.
 */
export async function contarTurnosActivosDeClientes(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    clienteIds: readonly string[];
    ahoraIso: string;
  },
): Promise<number> {
  if (params.clienteIds.length === 0) {
    return 0;
  }

  const supabase = getSupabaseAdminClient(env);

  const { count, error } = await supabase
    .from('turnos')
    .select('id', { count: 'exact', head: true })
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'confirmado')
    .is('eliminado_el', null)
    .gt('fecha_hora_fin', params.ahoraIso)
    .in('cliente_id', [...params.clienteIds]);

  if (error) {
    throw new Error(
      `Error al verificar el límite de turnos activos del cliente: ${error.message}`,
    );
  }

  return count ?? 0;
}

export async function insertarTurnoPublicoConfirmado(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string;
    servicioId: string;
    clienteId: string;
    fechaHoraInicioIso: string;
    fechaHoraFinIso: string;
    precioHistorico: number;
    duracionMinutosHistorica: number;
    tokenAutogestion: string;
  },
): Promise<TurnoInsertadoRow> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .insert({
      negocio_id: params.negocioId,
      peluquero_id: params.peluqueroId,
      servicio_id: params.servicioId,
      cliente_id: params.clienteId,
      fecha_hora_inicio: params.fechaHoraInicioIso,
      fecha_hora_fin: params.fechaHoraFinIso,
      precio_historico: params.precioHistorico,
      duracion_minutos_historica: params.duracionMinutosHistorica,
      estado: 'confirmado',
      es_sin_reserva: false,
      token_autogestion: params.tokenAutogestion,
    })
    .select(TURNO_PUBLICO_SELECT_COLUMNS)
    .single();

  if (error) {
    if (esErrorSolapamientoTurnoPostgres(error)) {
      throw new TurnoConcurrencia23P01Error();
    }
    throw new Error(`Error al guardar la reserva: ${error.message}`);
  }

  if (!data) {
    throw new Error('Error al guardar la reserva: sin respuesta de la base de datos.');
  }

  const raw = data as unknown as TurnoInsertadoRaw;
  return {
    ...raw,
    precio_historico: Number(raw.precio_historico),
    duracion_minutos_historica: Number(raw.duracion_minutos_historica),
  };
}
