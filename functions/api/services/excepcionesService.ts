import {
  buscarExcepcionVigentesSolapada,
  construirMensajeExcepcionSolapada,
  type CrearExcepcionAgendaInput,
  type CrearExcepcionResultadoData,
  type ExcepcionAgendaItem,
  type ExcepcionesAdminListData,
  type ListarExcepcionesQueryInput,
  type TurnoComprometidoItem,
} from '../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import {
  archivarExcepcionSoftDelete,
  buscarExcepcionActivaPorId,
  type ExcepcionAgendaRow,
  eliminarExcepcionFisicaCompensacion,
  insertarExcepcionAgenda,
  listarExcepcionesAgendaActivas,
  listarExcepcionesEnRangoFechas,
} from '../repositories/excepcionesRepository';
import {
  buscarTurnosConfirmadosEnRangoUtc,
  cancelarTurnosComprometidosPorPeluquero,
  type TurnoConfirmadoConDetalles,
} from '../repositories/turnosComprometidosRepository';
import {
  buscarMiembroEquipoPorId,
  listarMiembrosEquipoPorNegocio,
} from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import { enviarCorreosEnLote } from '../utils/email';
import { construirCorreosLoteCancelacionTurnos } from '../utils/emailTemplates';
import {
  construirUrlWhatsappArgentina,
  cordobaLocalAIsoUtc,
  formatearFechaArgentina,
  obtenerFechaHoraCordoba,
  obtenerHoyCordoba,
  sumarDiasCalendario,
} from '../utils/timezone';

export class ExcepcionPermisoDenegadoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ExcepcionPermisoDenegadoError';
  }
}
export class ExcepcionNoEncontradaError extends Error {
  constructor(mensaje = 'La excepción indicada no existe o ya fue levantada.') {
    super(mensaje);
    this.name = 'ExcepcionNoEncontradaError';
  }
}
export class ExcepcionValidacionNegocioError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ExcepcionValidacionNegocioError';
  }
}
export class TurnosComprometidosError extends Error {
  readonly turnos: TurnoComprometidoItem[];
  constructor(turnos: TurnoComprometidoItem[]) {
    super(
      turnos.length === 1
        ? 'La excepción afecta a 1 turno confirmado futuro. Revisá el detalle y confirmá explícitamente para cancelarlo y aplicar el bloqueo.'
        : `La excepción afecta a ${turnos.length} turnos confirmados futuros. Revisá el listado y confirmá explícitamente para cancelarlos y aplicar el bloqueo.`,
    );
    this.name = 'TurnosComprometidosError';
    this.turnos = turnos;
  }
}

export interface ExcepcionesServiceDeps {
  ahora?: Date;
  listarExcepcionesAgendaActivas: typeof listarExcepcionesAgendaActivas;
  listarMiembrosEquipoPorNegocio: typeof listarMiembrosEquipoPorNegocio;
  buscarMiembroEquipoPorId: typeof buscarMiembroEquipoPorId;
  listarExcepcionesEnRangoFechas: typeof listarExcepcionesEnRangoFechas;
  buscarTurnosConfirmadosEnRangoUtc: typeof buscarTurnosConfirmadosEnRangoUtc;
  insertarExcepcionAgenda: typeof insertarExcepcionAgenda;
  cancelarTurnosComprometidosPorPeluquero: typeof cancelarTurnosComprometidosPorPeluquero;
  eliminarExcepcionFisicaCompensacion: typeof eliminarExcepcionFisicaCompensacion;
  buscarExcepcionActivaPorId: typeof buscarExcepcionActivaPorId;
  archivarExcepcionSoftDelete: typeof archivarExcepcionSoftDelete;
}

const DEFAULT_DEPS: ExcepcionesServiceDeps = {
  listarExcepcionesAgendaActivas,
  listarMiembrosEquipoPorNegocio,
  buscarMiembroEquipoPorId,
  listarExcepcionesEnRangoFechas,
  buscarTurnosConfirmadosEnRangoUtc,
  insertarExcepcionAgenda,
  cancelarTurnosComprometidosPorPeluquero,
  eliminarExcepcionFisicaCompensacion,
  buscarExcepcionActivaPorId,
  archivarExcepcionSoftDelete,
};

export function turnoSolapaExcepcionEnCordoba(
  turno: { fecha_hora_inicio: string; fecha_hora_fin: string },
  excepcion: {
    fecha_inicio: string;
    fecha_fin: string;
    hora_inicio: string | null;
    hora_fin: string | null;
  },
): boolean {
  const turnoInicioMs = new Date(turno.fecha_hora_inicio).getTime();
  const turnoFinMs = new Date(turno.fecha_hora_fin).getTime();
  if (turnoFinMs <= turnoInicioMs) return false;

  if (excepcion.hora_inicio === null || excepcion.hora_fin === null) {
    const ventanaInicioMs = new Date(cordobaLocalAIsoUtc(excepcion.fecha_inicio, '00:00')).getTime();
    const ventanaFinMs = new Date(
      cordobaLocalAIsoUtc(sumarDiasCalendario(excepcion.fecha_fin, 1), '00:00'),
    ).getTime();
    return turnoInicioMs < ventanaFinMs && turnoFinMs > ventanaInicioMs;
  }

  const diaInicioTurno = obtenerFechaHoraCordoba(turno.fecha_hora_inicio).fecha;
  const diaFinTurno = obtenerFechaHoraCordoba(new Date(turnoFinMs - 1)).fecha;
  const primerDia = diaInicioTurno > excepcion.fecha_inicio ? diaInicioTurno : excepcion.fecha_inicio;
  const ultimoDia = diaFinTurno < excepcion.fecha_fin ? diaFinTurno : excepcion.fecha_fin;
  if (primerDia > ultimoDia) return false;

  let diaActual = primerDia;
  while (diaActual <= ultimoDia) {
    const ventanaInicioMs = new Date(cordobaLocalAIsoUtc(diaActual, excepcion.hora_inicio)).getTime();
    const ventanaFinMs = new Date(cordobaLocalAIsoUtc(diaActual, excepcion.hora_fin)).getTime();
    if (turnoInicioMs < ventanaFinMs && turnoFinMs > ventanaInicioMs) return true;
    diaActual = sumarDiasCalendario(diaActual, 1);
  }
  return false;
}

function mapearExcepcionItem(
  row: ExcepcionAgendaRow,
  mapaProfesionales: ReadonlyMap<string, PeluqueroActivoResumen>,
): ExcepcionAgendaItem {
  return {
    id: row.id,
    peluquero_id: row.peluquero_id,
    peluquero: row.peluquero_id ? (mapaProfesionales.get(row.peluquero_id) ?? null) : null,
    es_global: row.peluquero_id === null,
    es_dia_completo: row.hora_inicio === null && row.hora_fin === null,
    fecha_inicio: row.fecha_inicio,
    fecha_fin: row.fecha_fin,
    hora_inicio: row.hora_inicio,
    hora_fin: row.hora_fin,
    motivo: row.motivo,
    creado_el: row.creado_el,
  };
}

function construirTurnoComprometidoItem(
  turno: TurnoConfirmadoConDetalles,
  nombreComercial: string,
  motivoExcepcion: string | null,
): TurnoComprometidoItem {
  const inicioCordoba = obtenerFechaHoraCordoba(turno.fecha_hora_inicio);
  const finCordoba = obtenerFechaHoraCordoba(turno.fecha_hora_fin);
  const fechaLegible = formatearFechaArgentina(inicioCordoba.fecha);
  const detalleMotivo = motivoExcepcion ? ` (${motivoExcepcion})` : '';
  const textoWhatsapp = turno.cliente
    ? `Hola ${turno.cliente.nombre}, te escribimos de ${nombreComercial} para avisarte que debimos cancelar tu turno de ${turno.servicio.nombre} del ${fechaLegible} a las ${inicioCordoba.hora} hs${detalleMotivo}. Escribinos por acá si deseás reprogramarlo.`
    : '';

  return {
    id: turno.id,
    fecha_hora_inicio: turno.fecha_hora_inicio,
    fecha_hora_fin: turno.fecha_hora_fin,
    fecha_cordoba: inicioCordoba.fecha,
    hora_inicio_cordoba: inicioCordoba.hora,
    hora_fin_cordoba: finCordoba.hora,
    peluquero: turno.peluquero,
    servicio: turno.servicio,
    cliente: turno.cliente,
    whatsapp_url: construirUrlWhatsappArgentina(turno.cliente?.celular, textoWhatsapp),
  };
}

export async function listarExcepcionesAdmin(
  env: EnvBindings,
  auth: AuthContext,
  query: ListarExcepcionesQueryInput,
  depsOverride: Partial<ExcepcionesServiceDeps> = {},
): Promise<ExcepcionesAdminListData> {
  if (
    auth.rol !== 'admin' &&
    query.peluquero_id &&
    query.peluquero_id !== 'global' &&
    query.peluquero_id !== auth.usuarioId
  ) {
    throw new ExcepcionPermisoDenegadoError(
      'Solo podés consultar tus propias excepciones o los cierres generales del local.',
    );
  }

  const deps: ExcepcionesServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const hoyCordoba = obtenerHoyCordoba(deps.ahora);
  const [filas, miembros] = await Promise.all([
    deps.listarExcepcionesAgendaActivas(env, {
      negocioId: auth.negocioId,
      peluqueroFiltro: query.peluquero_id,
      desdeFecha: query.incluir_pasadas ? undefined : hoyCordoba,
    }),
    deps.listarMiembrosEquipoPorNegocio(env, auth.negocioId),
  ]);

  const mapaProfesionales = new Map<string, PeluqueroActivoResumen>(
    miembros.map((m) => [m.id, { id: m.id, nombre: m.nombre, apellido: m.apellido }]),
  );

  const peluquerosActivos: PeluqueroActivoResumen[] = miembros
    .filter((m) => m.es_peluquero && m.activo)
    .filter((m) => auth.rol === 'admin' || m.id === auth.usuarioId)
    .map((m) => ({ id: m.id, nombre: m.nombre, apellido: m.apellido }));

  const visibles =
    auth.rol !== 'admin'
      ? filas.filter((f) => f.peluquero_id === null || f.peluquero_id === auth.usuarioId)
      : filas;

  return {
    excepciones: visibles.map((f) => mapearExcepcionItem(f, mapaProfesionales)),
    peluqueros_activos: peluquerosActivos,
    hoy_cordoba: hoyCordoba,
  };
}

export interface ContextoNotificacionExcepcion {
  origin?: string;
  whatsappNegocio?: string | null;
  replyToCorreo?: string | null;
  enviarCorreosEnLoteFn?: typeof enviarCorreosEnLote;
}

export async function crearExcepcionAdmin(
  env: EnvBindings,
  auth: AuthContext,
  nombreComercial: string,
  input: CrearExcepcionAgendaInput,
  contextoNotificacion?: ContextoNotificacionExcepcion,
  depsOverride: Partial<ExcepcionesServiceDeps> = {},
): Promise<CrearExcepcionResultadoData> {
  if (auth.rol !== 'admin') {
    if (input.peluquero_id === null) {
      throw new ExcepcionPermisoDenegadoError(
        'Solo el administrador puede crear cierres globales para todo el local.',
      );
    }
    if (input.peluquero_id !== auth.usuarioId) {
      throw new ExcepcionPermisoDenegadoError(
        'Solo podés registrar excepciones sobre tu propia agenda.',
      );
    }
  }

  const deps: ExcepcionesServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const peluqueroIdEfectivo = auth.rol === 'admin' ? input.peluquero_id : auth.usuarioId;
  const inputEfectivo: CrearExcepcionAgendaInput = { ...input, peluquero_id: peluqueroIdEfectivo };

  let peluqueroResumen: PeluqueroActivoResumen | null = null;
  if (peluqueroIdEfectivo !== null) {
    const miembro = await deps.buscarMiembroEquipoPorId(env, auth.negocioId, peluqueroIdEfectivo);
    if (!miembro || !miembro.es_peluquero) {
      throw new ExcepcionNoEncontradaError(
        'El profesional indicado no existe o no atiende turnos en este local.',
      );
    }
    peluqueroResumen = { id: miembro.id, nombre: miembro.nombre, apellido: miembro.apellido };
  }

  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  const hoyCordoba = obtenerHoyCordoba(ahora);
  if (inputEfectivo.fecha_fin < hoyCordoba) {
    throw new ExcepcionValidacionNegocioError(
      'No se pueden registrar excepciones para fechas que ya finalizaron.',
    );
  }

  const vigentesEnRango = await deps.listarExcepcionesEnRangoFechas(env, {
    negocioId: auth.negocioId,
    fechaInicio: inputEfectivo.fecha_inicio,
    fechaFin: inputEfectivo.fecha_fin,
  });
  const excepcionSolapada = buscarExcepcionVigentesSolapada(inputEfectivo, vigentesEnRango);
  if (excepcionSolapada) {
    throw new ExcepcionValidacionNegocioError(
      construirMensajeExcepcionSolapada(inputEfectivo, excepcionSolapada),
    );
  }

  const rangoInicioUtcIso = cordobaLocalAIsoUtc(
    inputEfectivo.fecha_inicio,
    inputEfectivo.hora_inicio ?? '00:00',
  );
  const rangoFinUtcIso = inputEfectivo.hora_fin
    ? cordobaLocalAIsoUtc(inputEfectivo.fecha_fin, inputEfectivo.hora_fin)
    : cordobaLocalAIsoUtc(sumarDiasCalendario(inputEfectivo.fecha_fin, 1), '00:00');

  const ahoraIso = ahora.toISOString();
  const candidatos = await deps.buscarTurnosConfirmadosEnRangoUtc(env, {
    negocioId: auth.negocioId,
    peluqueroId: peluqueroIdEfectivo,
    ahoraIso,
    rangoInicioUtcIso,
    rangoFinUtcIso,
  });

  const solapados = candidatos.filter((t) => turnoSolapaExcepcionEnCordoba(t, inputEfectivo));
  const turnosComprometidos = solapados.map((t) =>
    construirTurnoComprometidoItem(t, nombreComercial, inputEfectivo.motivo),
  );

  if (turnosComprometidos.length > 0 && !inputEfectivo.confirmar_cancelacion_turnos) {
    throw new TurnosComprometidosError(turnosComprometidos);
  }

  const filaCreada = await deps.insertarExcepcionAgenda(env, {
    negocioId: auth.negocioId,
    peluqueroId: peluqueroIdEfectivo,
    fechaInicio: inputEfectivo.fecha_inicio,
    fechaFin: inputEfectivo.fecha_fin,
    horaInicio: inputEfectivo.hora_inicio,
    horaFin: inputEfectivo.hora_fin,
    motivo: inputEfectivo.motivo,
  });

  let correosCancelacionEnviados = 0;

  if (turnosComprometidos.length > 0) {
    const baseMotivo = inputEfectivo.motivo
      ? `Excepción de agenda: ${inputEfectivo.motivo}`
      : peluqueroIdEfectivo === null
        ? 'Cancelado por cierre excepcional del local.'
        : 'Cancelado por excepción horaria del profesional.';

    try {
      await deps.cancelarTurnosComprometidosPorPeluquero(env, {
        negocioId: auth.negocioId,
        turnoIds: turnosComprometidos.map((t) => t.id),
        motivoCancelacion: baseMotivo.slice(0, 200),
        ahoraIso,
      });
    } catch (err) {
      await deps.eliminarExcepcionFisicaCompensacion(env, auth.negocioId, filaCreada.id);
      throw err;
    }

    if (contextoNotificacion?.origin) {
      try {
        const mensajesCancelacion = construirCorreosLoteCancelacionTurnos({
          origin: contextoNotificacion.origin,
          nombreNegocio: nombreComercial,
          whatsappNegocio: contextoNotificacion.whatsappNegocio ?? null,
          replyToCorreo: contextoNotificacion.replyToCorreo ?? null,
          turnosCancelados: turnosComprometidos,
        });
        if (mensajesCancelacion.length > 0) {
          const enviarBatch = contextoNotificacion.enviarCorreosEnLoteFn ?? enviarCorreosEnLote;
          correosCancelacionEnviados = (await enviarBatch(env, mensajesCancelacion)).enviados;
        }
      } catch (err) {
        console.error('[excepcionesService] Error controlado enviando avisos de cancelación:', err);
      }
    }
  }

  const mapaProf = new Map<string, PeluqueroActivoResumen>();
  if (peluqueroResumen) mapaProf.set(peluqueroResumen.id, peluqueroResumen);

  return {
    excepcion: mapearExcepcionItem(filaCreada, mapaProf),
    turnos_cancelados_count: turnosComprometidos.length,
    turnos_cancelados: turnosComprometidos,
    correos_cancelacion_enviados: correosCancelacionEnviados,
  };
}

export async function eliminarExcepcionAdmin(
  env: EnvBindings,
  auth: AuthContext,
  excepcionId: string,
  depsOverride: Partial<ExcepcionesServiceDeps> = {},
): Promise<void> {
  const deps: ExcepcionesServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const existente = await deps.buscarExcepcionActivaPorId(env, auth.negocioId, excepcionId);
  if (!existente) throw new ExcepcionNoEncontradaError();

  if (auth.rol !== 'admin' && existente.peluquero_id !== auth.usuarioId) {
    throw new ExcepcionPermisoDenegadoError(
      'No tenés permisos para levantar esta excepción.',
    );
  }

  await deps.archivarExcepcionSoftDelete(env, auth.negocioId, excepcionId);
}
