import { resolverEstadoEfectivoTurno } from '../../../shared/estadoTurno';
import type {
  AgendaAdminData,
  ConsultarAgendaAdminQuery,
  TurnoAgendaAdminItem,
  VistaAgenda,
} from '../../../shared/schemas/agenda';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import {
  listarServiciosPasadaPorNegocio,
} from '../repositories/agendaAccionesRepository';
import {
  listarTurnosAgendaNegocioEnRangoUtc,
  listarTurnosAusentesPorContactosNegocio,
  type TurnoAgendaRow,
  type TurnoAusenteContactoRow,
} from '../repositories/agendaRepository';
import { listarMiembrosEquipoPorNegocio } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import {
  construirUrlWhatsappArgentina,
  cordobaLocalAIsoUtc,
  formatearFechaArgentina,
  normalizarCelularArgentina,
  obtenerFechaHoraCordoba,
  obtenerHoyCordoba,
  sumarDiasCalendario,
} from '../utils/timezone';
import { obtenerDiaSemanaCordoba } from './disponibilidad';

export class AgendaNoEncontradoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AgendaNoEncontradoError';
  }
}

export interface RangoAgendaCordoba {
  fechaPivote: string;
  fechaDesde: string;
  fechaHasta: string;
  rangoInicioUtcIso: string;
  rangoFinExclusivoUtcIso: string;
}

/**
 * Calcula los límites exactos en `America/Argentina/Cordoba` (`UTC-3`) para vista
 * diaria (`[fecha, fecha]`) o semanal (`[Lunes, Domingo]` que contiene a `fecha`).
 */
export function calcularRangoFechasAgendaCordoba(
  vista: VistaAgenda,
  fechaPivote: string,
): RangoAgendaCordoba {
  let fechaDesde = fechaPivote;
  let fechaHasta = fechaPivote;

  if (vista === 'semana') {
    const diaSemana = obtenerDiaSemanaCordoba(fechaPivote);
    const diasDesdeLunes = diaSemana === 0 ? 6 : diaSemana - 1;
    fechaDesde = sumarDiasCalendario(fechaPivote, -diasDesdeLunes);
    fechaHasta = sumarDiasCalendario(fechaDesde, 6);
  }

  return {
    fechaPivote,
    fechaDesde,
    fechaHasta,
    rangoInicioUtcIso: cordobaLocalAIsoUtc(fechaDesde, '00:00'),
    rangoFinExclusivoUtcIso: cordobaLocalAIsoUtc(
      sumarDiasCalendario(fechaHasta, 1),
      '00:00',
    ),
  };
}

/**
 * Cruza en memoria (sin N+1) cuántos turnos en estado `'ausente'` registra cada cliente
 * dentro del mismo negocio coincidiendo por `correo` normalizado O `celular` normalizado
 * (o mismo `cliente_id`), excluyendo siempre el propio `turno.id`.
 */
export function contarAusenciasPreviasBatch(
  turnos: readonly Pick<TurnoAgendaRow, 'id' | 'cliente'>[],
  ausentesNegocio: readonly TurnoAusenteContactoRow[],
): Map<string, number> {
  const resultado = new Map<string, number>();

  if (turnos.length === 0 || ausentesNegocio.length === 0) {
    for (const t of turnos) {
      resultado.set(t.id, 0);
    }
    return resultado;
  }

  const ausentesNormalizados = ausentesNegocio.map((a) => ({
    turnoId: a.turno_id,
    clienteId: a.cliente_id,
    correo: a.correo.trim().toLowerCase(),
    celular: normalizarCelularArgentina(a.celular),
  }));

  for (const turno of turnos) {
    if (!turno.cliente) {
      resultado.set(turno.id, 0);
      continue;
    }

    const correoCliente = turno.cliente.correo.trim().toLowerCase();
    const celularCliente = normalizarCelularArgentina(turno.cliente.celular);
    const turnosAusentesUnicos = new Set<string>();

    for (const ausente of ausentesNormalizados) {
      if (ausente.turnoId === turno.id) {
        continue;
      }

      const coincideCorreo =
        correoCliente.length > 0 && ausente.correo === correoCliente;
      const coincideCelular =
        celularCliente.length > 0 && ausente.celular === celularCliente;
      const coincideId = ausente.clienteId === turno.cliente.id;

      if (coincideCorreo || coincideCelular || coincideId) {
        turnosAusentesUnicos.add(ausente.turnoId);
      }
    }

    resultado.set(turno.id, turnosAusentesUnicos.size);
  }

  return resultado;
}

export interface ObtenerAgendaAdminDeps {
  ahora?: Date;
  listarMiembrosEquipoPorNegocio: typeof listarMiembrosEquipoPorNegocio;
  listarTurnosAgendaNegocioEnRangoUtc: typeof listarTurnosAgendaNegocioEnRangoUtc;
  listarTurnosAusentesPorContactosNegocio: typeof listarTurnosAusentesPorContactosNegocio;
  listarServiciosPasadaPorNegocio?: typeof listarServiciosPasadaPorNegocio;
}

const DEFAULT_DEPS: ObtenerAgendaAdminDeps = {
  listarMiembrosEquipoPorNegocio,
  listarTurnosAgendaNegocioEnRangoUtc,
  listarTurnosAusentesPorContactosNegocio,
  listarServiciosPasadaPorNegocio,
};

export async function obtenerAgendaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  nombreComercial: string,
  query: ConsultarAgendaAdminQuery,
  depsOverride: Partial<ObtenerAgendaAdminDeps> = {},
): Promise<AgendaAdminData> {
  const deps: ObtenerAgendaAdminDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  const hoyCordoba = obtenerHoyCordoba(ahora);
  const fechaPivote = query.fecha ?? hoyCordoba;

  // Regla RBAC en servidor: si no es `admin`, forzar siempre su propio `usuarioId`
  // ignorando cualquier `peluquero_id` recibido en la query string.
  let peluqueroFiltroId: string | null;
  let peluquerosSelector: PeluqueroActivoResumen[];
  let peluquerosActivos: PeluqueroActivoResumen[];

  if (auth.rol !== 'admin') {
    peluqueroFiltroId = auth.usuarioId;
    const propio: PeluqueroActivoResumen = {
      id: auth.usuarioId,
      nombre: auth.usuario.nombre,
      apellido: auth.usuario.apellido,
    };
    peluquerosSelector = [propio];
    peluquerosActivos = auth.esPeluquero ? [propio] : [];
  } else {
    const miembros = await deps.listarMiembrosEquipoPorNegocio(
      env,
      auth.negocioId,
    );
    const soloPeluqueros = miembros
      .filter((m) => m.es_peluquero)
      .sort((a, b) => {
        if (a.id === auth.usuarioId) return -1;
        if (b.id === auth.usuarioId) return 1;
        return 0;
      });
    peluquerosSelector = soloPeluqueros.map((m) => ({
      id: m.id,
      nombre: m.nombre,
      apellido: m.apellido,
    }));
    peluquerosActivos = soloPeluqueros
      .filter((m) => m.activo)
      .map((m) => ({
        id: m.id,
        nombre: m.nombre,
        apellido: m.apellido,
      }));

    if (query.peluquero_id !== null) {
      const perteneceAlLocal = peluquerosSelector.some(
        (p) => p.id === query.peluquero_id,
      );
      if (!perteneceAlLocal) {
        throw new AgendaNoEncontradoError(
          'El profesional seleccionado no existe o no atiende turnos en este local.',
        );
      }
    }
    peluqueroFiltroId = query.peluquero_id;
  }

  const rango = calcularRangoFechasAgendaCordoba(query.vista, fechaPivote);
  const peluquerosActivosSet = new Set(peluquerosActivos.map((p) => p.id));

  const [filasTurnos, serviciosPasada] = await Promise.all([
    deps.listarTurnosAgendaNegocioEnRangoUtc(env, {
      negocioId: auth.negocioId,
      peluqueroId: peluqueroFiltroId,
      rangoInicioUtcIso: rango.rangoInicioUtcIso,
      rangoFinExclusivoUtcIso: rango.rangoFinExclusivoUtcIso,
    }),
    deps.listarServiciosPasadaPorNegocio
      ? deps.listarServiciosPasadaPorNegocio(env, {
          negocioId: auth.negocioId,
          peluquerosActivosIds: peluquerosActivosSet,
          filtrarPeluqueroId: auth.rol !== 'admin' ? auth.usuarioId : null,
        })
      : Promise.resolve([]),
  ]);

  const clientesEnRango = filasTurnos
    .map((t) => t.cliente)
    .filter((c): c is NonNullable<TurnoAgendaRow['cliente']> => c !== null);

  const clienteIdsBase = [...new Set(clientesEnRango.map((c) => c.id))];
  const correosNormalizados = [
    ...new Set(
      clientesEnRango
        .map((c) => c.correo.trim().toLowerCase())
        .filter((correo) => correo.length > 0),
    ),
  ];
  const celularesNormalizados = [
    ...new Set(
      clientesEnRango
        .map((c) => normalizarCelularArgentina(c.celular))
        .filter((cel) => cel.length > 0),
    ),
  ];

  const ausentesRelacionados =
    clientesEnRango.length > 0
      ? await deps.listarTurnosAusentesPorContactosNegocio(env, {
          negocioId: auth.negocioId,
          clienteIdsBase,
          correosNormalizados,
          celularesNormalizados,
        })
      : [];

  const conteoAusenciasPorTurno = contarAusenciasPreviasBatch(
    filasTurnos,
    ausentesRelacionados,
  );

  const turnos: TurnoAgendaAdminItem[] = filasTurnos.map((fila) => {
    const inicioCordoba = obtenerFechaHoraCordoba(fila.fecha_hora_inicio);
    const finCordoba = obtenerFechaHoraCordoba(fila.fecha_hora_fin);
    const estadoEfectivo = resolverEstadoEfectivoTurno(
      {
        estado: fila.estado,
        fecha_hora_fin: fila.fecha_hora_fin,
      },
      ahora,
    );

    const textoWhatsapp = fila.cliente
      ? `Hola ${fila.cliente.nombre}, te escribimos de ${nombreComercial} por tu turno de ${fila.servicio.nombre} del ${formatearFechaArgentina(inicioCordoba.fecha)} a las ${inicioCordoba.hora} hs.`
      : undefined;

    return {
      id: fila.id,
      fecha_cordoba: inicioCordoba.fecha,
      hora_inicio_cordoba: inicioCordoba.hora,
      hora_fin_cordoba: finCordoba.hora,
      fecha_hora_inicio: fila.fecha_hora_inicio,
      fecha_hora_fin: fila.fecha_hora_fin,
      estado_persistido: fila.estado,
      estado_efectivo: estadoEfectivo,
      es_sin_reserva: fila.es_sin_reserva,
      precio_historico: fila.precio_historico,
      duracion_minutos_historica: fila.duracion_minutos_historica,
      motivo_cancelacion: fila.motivo_cancelacion,
      peluquero: fila.peluquero,
      servicio: fila.servicio,
      cliente: fila.cliente,
      ausencias_previas: conteoAusenciasPorTurno.get(fila.id) ?? 0,
      whatsapp_url: construirUrlWhatsappArgentina(
        fila.cliente?.celular,
        textoWhatsapp,
      ),
    };
  });

  return {
    vista: query.vista,
    fecha_pivote: rango.fechaPivote,
    fecha_desde: rango.fechaDesde,
    fecha_hasta: rango.fechaHasta,
    hoy_cordoba: hoyCordoba,
    ahora_iso: ahora.toISOString(),
    peluquero_filtro_id: peluqueroFiltroId,
    peluqueros: peluquerosSelector,
    peluqueros_activos: peluquerosActivos,
    servicios_pasada: serviciosPasada,
    turnos,
  };
}
