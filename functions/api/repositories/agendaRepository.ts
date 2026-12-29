import type { EstadoTurno } from '../../../shared/estadoTurno';
import type { ClienteAgendaAdminItem } from '../../../shared/schemas/agenda';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

interface TurnoAgendaRaw {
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

export interface TurnoAgendaRow {
  id: string;
  peluquero_id: string;
  servicio_id: string;
  cliente_id: string | null;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  precio_historico: number;
  duracion_minutos_historica: number;
  estado: EstadoTurno;
  es_sin_reserva: boolean;
  motivo_cancelacion: string | null;
  peluquero: PeluqueroActivoResumen;
  servicio: { id: string; nombre: string };
  cliente: ClienteAgendaAdminItem | null;
}

export interface TurnoAusenteContactoRow {
  turno_id: string;
  cliente_id: string;
  correo: string;
  celular: string;
}

const TURNO_AGENDA_SELECT =
  'id, peluquero_id, servicio_id, cliente_id, fecha_hora_inicio, fecha_hora_fin, precio_historico, duracion_minutos_historica, estado, es_sin_reserva, motivo_cancelacion';

/**
 * Lista los turnos vigentes (`eliminado_el IS NULL`) de `negocioId` cuyo inicio cae
 * dentro de `[rangoInicioUtcIso, rangoFinExclusivoUtcIso)`, enriqueciendo profesional,
 * servicio y cliente (soportando `cliente_id = NULL` cuando `es_sin_reserva = true`).
 */
export async function listarTurnosAgendaNegocioEnRangoUtc(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string | null;
    rangoInicioUtcIso: string;
    rangoFinExclusivoUtcIso: string;
  },
): Promise<TurnoAgendaRow[]> {
  const supabase = getSupabaseAdminClient(env);

  let query = supabase
    .from('turnos')
    .select(TURNO_AGENDA_SELECT)
    .eq('negocio_id', params.negocioId)
    .is('eliminado_el', null)
    .gte('fecha_hora_inicio', params.rangoInicioUtcIso)
    .lt('fecha_hora_inicio', params.rangoFinExclusivoUtcIso);

  if (params.peluqueroId !== null) {
    query = query.eq('peluquero_id', params.peluqueroId);
  }

  const { data, error } = await query.order('fecha_hora_inicio', {
    ascending: true,
  });

  if (error) {
    throw new Error(`Error al consultar turnos de la agenda: ${error.message}`);
  }

  const filas = (data ?? []) as unknown as TurnoAgendaRaw[];
  if (filas.length === 0) {
    return [];
  }

  const peluqueroIds = [...new Set(filas.map((f) => f.peluquero_id))];
  const servicioIds = [...new Set(filas.map((f) => f.servicio_id))];
  const clienteIds = [
    ...new Set(
      filas
        .map((f) => f.cliente_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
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
          .select('id, nombre, apellido, correo, celular')
          .eq('negocio_id', params.negocioId)
          .is('eliminado_el', null)
          .in('id', clienteIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (usuariosRes.error) {
    throw new Error(
      `Error al leer profesionales de la agenda: ${usuariosRes.error.message}`,
    );
  }
  if (serviciosRes.error) {
    throw new Error(
      `Error al leer servicios de la agenda: ${serviciosRes.error.message}`,
    );
  }
  if (clientesRes.error) {
    throw new Error(
      `Error al leer clientes de la agenda: ${clientesRes.error.message}`,
    );
  }

  const mapaPeluqueros = new Map(
    ((usuariosRes.data ?? []) as PeluqueroActivoResumen[]).map((u) => [u.id, u]),
  );
  const mapaServicios = new Map(
    ((serviciosRes.data ?? []) as Array<{ id: string; nombre: string }>).map(
      (s) => [s.id, s],
    ),
  );
  const mapaClientes = new Map(
    ((clientesRes.data ?? []) as ClienteAgendaAdminItem[]).map((c) => [c.id, c]),
  );

  return filas.map((raw) => ({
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
    peluquero: mapaPeluqueros.get(raw.peluquero_id) ?? {
      id: raw.peluquero_id,
      nombre: 'Profesional',
      apellido: '',
    },
    servicio: mapaServicios.get(raw.servicio_id) ?? {
      id: raw.servicio_id,
      nombre: 'Servicio',
    },
    cliente: raw.cliente_id ? (mapaClientes.get(raw.cliente_id) ?? null) : null,
  }));
}

/**
 * Consulta batch (sin N+1) de todos los turnos en estado `'ausente'` (`eliminado_el IS NULL`)
 * dentro de `negocioId` asociados a cualquier cliente del negocio que coincida por
 * `correo` normalizado, `celular` normalizado o `clienteIdsBase`.
 */
export async function listarTurnosAusentesPorContactosNegocio(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    clienteIdsBase: readonly string[];
    correosNormalizados: readonly string[];
    celularesNormalizados: readonly string[];
  },
): Promise<TurnoAusenteContactoRow[]> {
  if (
    params.clienteIdsBase.length === 0 &&
    params.correosNormalizados.length === 0 &&
    params.celularesNormalizados.length === 0
  ) {
    return [];
  }

  const supabase = getSupabaseAdminClient(env);

  const [porIdRes, porCorreoRes, porCelularRes] = await Promise.all([
    params.clienteIdsBase.length > 0
      ? supabase
          .from('clientes')
          .select('id, correo, celular')
          .eq('negocio_id', params.negocioId)
          .is('eliminado_el', null)
          .in('id', [...params.clienteIdsBase])
      : Promise.resolve({ data: [], error: null }),
    params.correosNormalizados.length > 0
      ? supabase
          .from('clientes')
          .select('id, correo, celular')
          .eq('negocio_id', params.negocioId)
          .is('eliminado_el', null)
          .in('correo', [...params.correosNormalizados])
      : Promise.resolve({ data: [], error: null }),
    params.celularesNormalizados.length > 0
      ? supabase
          .from('clientes')
          .select('id, correo, celular')
          .eq('negocio_id', params.negocioId)
          .is('eliminado_el', null)
          .in('celular', [...params.celularesNormalizados])
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (porIdRes.error || porCorreoRes.error || porCelularRes.error) {
    const detalle =
      porIdRes.error?.message ??
      porCorreoRes.error?.message ??
      porCelularRes.error?.message ??
      'Error desconocido';
    throw new Error(`Error al consultar contactos para alerta de ausencias: ${detalle}`);
  }

  interface ClienteContactoMini {
    id: string;
    correo: string;
    celular: string;
  }

  const clientesMapa = new Map<string, ClienteContactoMini>();
  for (const fila of [
    ...((porIdRes.data ?? []) as ClienteContactoMini[]),
    ...((porCorreoRes.data ?? []) as ClienteContactoMini[]),
    ...((porCelularRes.data ?? []) as ClienteContactoMini[]),
  ]) {
    clientesMapa.set(fila.id, fila);
  }

  if (clientesMapa.size === 0) {
    return [];
  }

  const { data: ausentesData, error: ausentesError } = await supabase
    .from('turnos')
    .select('id, cliente_id')
    .eq('negocio_id', params.negocioId)
    .eq('estado', 'ausente')
    .is('eliminado_el', null)
    .in('cliente_id', [...clientesMapa.keys()]);

  if (ausentesError) {
    throw new Error(
      `Error al consultar historial de ausencias: ${ausentesError.message}`,
    );
  }

  const resultado: TurnoAusenteContactoRow[] = [];
  for (const turno of (ausentesData ?? []) as Array<{
    id: string;
    cliente_id: string | null;
  }>) {
    if (!turno.cliente_id) continue;
    const contacto = clientesMapa.get(turno.cliente_id);
    if (!contacto) continue;
    resultado.push({
      turno_id: turno.id,
      cliente_id: turno.cliente_id,
      correo: contacto.correo,
      celular: contacto.celular,
    });
  }

  return resultado;
}
