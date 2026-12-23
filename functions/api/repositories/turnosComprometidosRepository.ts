import type { TurnoComprometidoCliente } from '../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

interface TurnoConfirmadoRaw {
  id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string | null;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
}

export interface TurnoConfirmadoConDetalles {
  id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  peluquero: PeluqueroActivoResumen;
  servicio: {
    id: string;
    nombre: string;
  };
  cliente: TurnoComprometidoCliente | null;
}

const TURNO_SELECT_COLUMNS = [
  'id',
  'peluquero_id',
  'servicio_id',
  'cliente_id',
  'fecha_hora_inicio',
  'fecha_hora_fin',
].join(', ');

/**
 * Consulta turnos futuros en estado `confirmado` (`eliminado_el IS NULL`) dentro de un
 * rango horario UTC acotado al negocio (y opcionalmente a un profesional puntual),
 * enriqueciendo cliente, servicio y profesional en consultas filtradas por `negocio_id`.
 */
export async function buscarTurnosConfirmadosEnRangoUtc(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string | null;
    ahoraIso: string;
    rangoInicioUtcIso: string;
    rangoFinUtcIso: string;
  },
): Promise<TurnoConfirmadoConDetalles[]> {
  const supabase = getSupabaseAdminClient(env);

  let query = supabase
    .from('turnos')
    .select(TURNO_SELECT_COLUMNS)
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'confirmado')
    .is('eliminado_el', null)
    .gte('fecha_hora_inicio', params.ahoraIso)
    .lt('fecha_hora_inicio', params.rangoFinUtcIso)
    .gt('fecha_hora_fin', params.rangoInicioUtcIso);

  if (params.peluqueroId !== null) {
    query = query.eq('peluquero_id', params.peluqueroId);
  }

  const { data, error } = await query.order('fecha_hora_inicio', {
    ascending: true,
  });

  if (error) {
    throw new Error(
      `Error al verificar turnos comprometidos: ${error.message}`,
    );
  }

  const filas = (data ?? []) as unknown as TurnoConfirmadoRaw[];
  if (filas.length === 0) {
    return [];
  }

  const peluqueroIds = [...new Set(filas.map((f) => f.peluquero_id))];
  const servicioIds = [...new Set(filas.map((f) => f.servicio_id))];
  const clienteIds = [
    ...new Set(filas.map((f) => f.cliente_id).filter((id): id is string => Boolean(id))),
  ];

  const [usuariosRes, serviciosRes, clientesRes] = await Promise.all([
    supabase
      .from('usuarios')
      .select('id, nombre, apellido')
      .eq('negocio_id', params.negocioId)
      .in('id', peluqueroIds),
    supabase
      .from('servicios')
      .select('id, nombre')
      .eq('negocio_id', params.negocioId)
      .in('id', servicioIds),
    clienteIds.length > 0
      ? supabase
          .from('clientes')
          .select('id, nombre, apellido, celular, correo')
          .eq('negocio_id', params.negocioId)
          .is('eliminado_el', null)
          .in('id', clienteIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (usuariosRes.error) {
    throw new Error(`Error al leer profesionales de turnos: ${usuariosRes.error.message}`);
  }
  if (serviciosRes.error) {
    throw new Error(`Error al leer servicios de turnos: ${serviciosRes.error.message}`);
  }
  if (clientesRes.error) {
    throw new Error(`Error al leer clientes de turnos: ${clientesRes.error.message}`);
  }

  const mapaPeluqueros = new Map(
    ((usuariosRes.data ?? []) as PeluqueroActivoResumen[]).map((u) => [u.id, u]),
  );
  const mapaServicios = new Map(
    ((serviciosRes.data ?? []) as Array<{ id: string; nombre: string }>).map((s) => [
      s.id,
      s,
    ]),
  );
  const mapaClientes = new Map(
    ((clientesRes.data ?? []) as TurnoComprometidoCliente[]).map((c) => [c.id, c]),
  );

  return filas.map((fila) => ({
    id: fila.id,
    fecha_hora_inicio: fila.fecha_hora_inicio,
    fecha_hora_fin: fila.fecha_hora_fin,
    peluquero: mapaPeluqueros.get(fila.peluquero_id) ?? {
      id: fila.peluquero_id,
      nombre: 'Profesional',
      apellido: '',
    },
    servicio: mapaServicios.get(fila.servicio_id) ?? {
      id: fila.servicio_id,
      nombre: 'Servicio',
    },
    cliente: fila.cliente_id ? (mapaClientes.get(fila.cliente_id) ?? null) : null,
  }));
}

/**
 * Pasa los turnos comprometidos a `cancelado_por_peluquero`, registra el motivo e
 * invalida el token de autogestión (`token_invalidado_el`), manteniendo `token_autogestion`
 * no nulo para respetar el CHECK de integridad de la tabla `turnos`.
 */
export async function cancelarTurnosComprometidosPorPeluquero(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    turnoIds: string[];
    motivoCancelacion: string;
    ahoraIso: string;
  },
): Promise<void> {
  if (params.turnoIds.length === 0) {
    return;
  }

  const supabase = getSupabaseAdminClient(env);

  const { error } = await supabase
    .from('turnos')
    .update({
      estado: 'cancelado_por_peluquero',
      motivo_cancelacion: params.motivoCancelacion,
      token_invalidado_el: params.ahoraIso,
    })
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'confirmado')
    .is('eliminado_el', null)
    .in('id', params.turnoIds);

  if (error) {
    throw new Error(
      `Error al cancelar los turnos comprometidos: ${error.message}`,
    );
  }
}
