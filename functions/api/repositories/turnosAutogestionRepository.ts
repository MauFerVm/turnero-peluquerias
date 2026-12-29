import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';
import {
  esErrorSolapamientoTurnoPostgres,
  TurnoConcurrencia23P01Error,
} from './turnosPublicosRepository';

export interface ClienteAutogestionRow {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  celular: string;
}

export interface TurnoAutogestionRow {
  id: string;
  negocio_id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string | null;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number;
  duracion_minutos_historica: number;
  estado: string;
  token_autogestion: string;
  token_invalidado_el: string | null;
  cantidad_reprogramaciones: number;
  peluquero: PeluqueroActivoResumen;
  servicio: { id: string; nombre: string };
  cliente: ClienteAutogestionRow | null;
}

interface TurnoAutogestionRaw {
  id: string;
  negocio_id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string | null;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number | string;
  duracion_minutos_historica: number | string;
  estado: string;
  token_autogestion: string;
  token_invalidado_el: string | null;
  cantidad_reprogramaciones: number | string;
}

const TURNO_AUTOGESTION_COLUMNS = [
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
  'token_invalidado_el',
  'cantidad_reprogramaciones',
].join(', ');

/**
 * Busca un turno exclusivamente por `token_autogestion` + `negocio_id` + `eliminado_el IS NULL`
 * (aislamiento multi-tenant y anti-IDOR) y lo enriquece con profesional, servicio y cliente.
 */
export async function buscarTurnoAutogestionPorToken(
  env: SupabaseEnv,
  params: { negocioId: string; token: string },
): Promise<TurnoAutogestionRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .select(TURNO_AUTOGESTION_COLUMNS)
    .eq('negocio_id', params.negocioId)
    .eq('token_autogestion', params.token)
    .eq('es_sin_reserva', false)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar el turno por enlace: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  const raw = data as unknown as TurnoAutogestionRaw;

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

  if (usuarioRes.error) {
    throw new Error(`Error al leer el profesional del turno: ${usuarioRes.error.message}`);
  }
  if (servicioRes.error) {
    throw new Error(`Error al leer el servicio del turno: ${servicioRes.error.message}`);
  }
  if (clienteRes.error) {
    throw new Error(`Error al leer el cliente del turno: ${clienteRes.error.message}`);
  }

  return {
    id: raw.id,
    negocio_id: raw.negocio_id,
    peluquero_id: raw.peluquero_id,
    servicio_id: raw.servicio_id,
    cliente_id: raw.cliente_id,
    fecha_hora_inicio: raw.fecha_hora_inicio,
    fecha_hora_fin: raw.fecha_hora_fin,
    precio_historico: Number(raw.precio_historico),
    duracion_minutos_historica: Number(raw.duracion_minutos_historica),
    estado: raw.estado,
    token_autogestion: raw.token_autogestion,
    token_invalidado_el: raw.token_invalidado_el ?? null,
    cantidad_reprogramaciones: Number(raw.cantidad_reprogramaciones),
    peluquero:
      (usuarioRes.data as PeluqueroActivoResumen | null) ?? {
        id: raw.peluquero_id,
        nombre: 'Profesional',
        apellido: '',
      },
    servicio:
      (servicioRes.data as { id: string; nombre: string } | null) ?? {
        id: raw.servicio_id,
        nombre: 'Servicio',
      },
    cliente: (clienteRes.data as ClienteAutogestionRow | null) ?? null,
  };
}

/**
 * Para `GET /api/public/disponibilidad?excluir_token=`: resuelve (sin exponer IDs) el turno
 * confirmado y vigente del mismo negocio cuyo bloqueo debe ignorarse al reprogramar.
 */
export async function buscarTurnoConfirmadoVigentePorToken(
  env: SupabaseEnv,
  params: { negocioId: string; token: string },
): Promise<{
  id: string;
  servicio_id: string;
  duracion_minutos_historica: number;
} | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .select('id, servicio_id, duracion_minutos_historica')
    .eq('negocio_id', params.negocioId)
    .eq('token_autogestion', params.token)
    .eq('estado', 'confirmado')
    .is('token_invalidado_el', null)
    .is('eliminado_el', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al resolver el turno a excluir: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  const fila = data as unknown as {
    id: string;
    servicio_id: string;
    duracion_minutos_historica: number | string;
  };
  return {
    id: fila.id,
    servicio_id: fila.servicio_id,
    duracion_minutos_historica: Number(fila.duracion_minutos_historica),
  };
}

/**
 * Cancelación atómica por el cliente. `turnos.token_autogestion` es nullable pero el CHECK
 * `es_sin_reserva = true OR (cliente_id IS NOT NULL AND token_autogestion IS NOT NULL)` impide
 * dejarlo en NULL en reservas web: se ROTA a un UUID nuevo y se marca `token_invalidado_el`,
 * por lo que el enlace anterior deja de responder.
 */
export async function cancelarTurnoPorCliente(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoId: string;
    tokenActual: string;
    nuevoToken: string;
    ahoraIso: string;
  },
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .update({
      estado: 'cancelado_por_cliente',
      token_autogestion: params.nuevoToken,
      token_invalidado_el: params.ahoraIso,
      motivo_cancelacion: 'Cancelado por el cliente desde su enlace de autogestión.',
    })
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'confirmado')
    .eq('token_autogestion', params.tokenActual)
    .is('eliminado_el', null)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Error al cancelar el turno: ${error.message}`);
  }

  return Boolean(data);
}

export interface TurnoReprogramadoRow {
  id: string;
  peluquero_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  cantidad_reprogramaciones: number;
  token_autogestion: string;
}

/**
 * UPDATE atómico de reprogramación (filtra `id + negocio_id + estado + token actual + contador`):
 * si otra petición ya rotó el token o cambió el contador, no afecta filas y devuelve `null`.
 * Mantiene `precio_historico` y `duracion_minutos_historica` intactos. Mapea `23P01` a
 * `TurnoConcurrencia23P01Error` (409).
 */
export async function reprogramarTurnoAtomico(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoId: string;
    tokenActual: string;
    nuevoToken: string;
    cantidadReprogramacionesActual: number;
    peluqueroId: string;
    fechaHoraInicioIso: string;
    fechaHoraFinIso: string;
  },
): Promise<TurnoReprogramadoRow | null> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('turnos')
    .update({
      fecha_hora_inicio: params.fechaHoraInicioIso,
      fecha_hora_fin: params.fechaHoraFinIso,
      peluquero_id: params.peluqueroId,
      cantidad_reprogramaciones: params.cantidadReprogramacionesActual + 1,
      token_autogestion: params.nuevoToken,
    })
    .eq('id', params.turnoId)
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'confirmado')
    .eq('token_autogestion', params.tokenActual)
    .eq('cantidad_reprogramaciones', params.cantidadReprogramacionesActual)
    .is('eliminado_el', null)
    .select(
      'id, peluquero_id, fecha_hora_inicio, fecha_hora_fin, cantidad_reprogramaciones, token_autogestion',
    )
    .maybeSingle();

  if (error) {
    if (esErrorSolapamientoTurnoPostgres(error)) {
      throw new TurnoConcurrencia23P01Error();
    }
    throw new Error(`Error al reprogramar el turno: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  const fila = data as unknown as TurnoReprogramadoRow & {
    cantidad_reprogramaciones: number | string;
  };
  return { ...fila, cantidad_reprogramaciones: Number(fila.cantidad_reprogramaciones) };
}
