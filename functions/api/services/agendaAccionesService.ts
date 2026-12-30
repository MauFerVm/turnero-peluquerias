import type { EstadoTurno } from '../../../shared/estadoTurno';
import { resolverEstadoEfectivoTurno } from '../../../shared/estadoTurno';
import type {
  ActualizarAusenciaTurnoInput,
  CancelarTurnoAgendaInput,
  CrearClientePasadaInput,
  TurnoAgendaAdminItem,
} from '../../../shared/schemas/agenda';
import {
  actualizarEstadoAusenciaTurno,
  anularClientePasadaPorId,
  buscarTurnoAgendaPorId,
  cancelarTurnoWebPorPeluquero,
  insertarClientePasadaCompletado,
  listarServiciosPasadaPorNegocio,
  listarTurnosSolapadosParaPasada,
} from '../repositories/agendaAccionesRepository';
import { listarExcepcionesEnRangoFechas } from '../repositories/excepcionesRepository';
import { listarHorariosPeluqueroActivos } from '../repositories/horariosPeluqueroRepository';
import {
  esErrorSolapamientoTurnoPostgres,
  TurnoConcurrencia23P01Error,
} from '../repositories/turnosPublicosRepository';
import { buscarMiembroEquipoPorId } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import { enviarCorreo } from '../utils/email';
import { construirCorreoCancelacionPorExcepcion } from '../utils/emailTemplates';
import { obtenerFechaHoraCordoba } from '../utils/timezone';
import { AgendaNoEncontradoError } from './agendaAdminService';
import {
  evaluarAdvertenciasClientePasada,
  SolapamientoClientePasadaError,
} from './agendaPasadaValidaciones';

export { SolapamientoClientePasadaError };

export class AgendaPermisoDenegadoError extends Error {
  constructor(mensaje = 'Solo podés operar sobre tus propios turnos.') {
    super(mensaje);
    this.name = 'AgendaPermisoDenegadoError';
  }
}
export class AgendaReglaNegocioError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AgendaReglaNegocioError';
  }
}
export class AgendaConcurrenciaError extends Error {
  constructor(
    mensaje = 'No se pudo completar el cambio porque el horario ya fue ocupado por otra reserva.',
  ) {
    super(mensaje);
    this.name = 'AgendaConcurrenciaError';
  }
}

export interface AgendaAccionesDeps {
  ahora?: Date;
  origin?: string;
  whatsappNegocio?: string | null;
  replyToCorreo?: string | null;
  generarToken: () => string;
  buscarTurnoAgendaPorId: typeof buscarTurnoAgendaPorId;
  actualizarEstadoAusenciaTurno: typeof actualizarEstadoAusenciaTurno;
  cancelarTurnoWebPorPeluquero: typeof cancelarTurnoWebPorPeluquero;
  anularClientePasadaPorId: typeof anularClientePasadaPorId;
  buscarMiembroEquipoPorId: typeof buscarMiembroEquipoPorId;
  listarServiciosPasadaPorNegocio: typeof listarServiciosPasadaPorNegocio;
  listarTurnosSolapadosParaPasada: typeof listarTurnosSolapadosParaPasada;
  listarHorariosPeluqueroActivos: typeof listarHorariosPeluqueroActivos;
  listarExcepcionesEnRangoFechas: typeof listarExcepcionesEnRangoFechas;
  insertarClientePasadaCompletado: typeof insertarClientePasadaCompletado;
  enviarCorreo: typeof enviarCorreo;
}

const DEFAULT_DEPS: AgendaAccionesDeps = {
  generarToken: () => crypto.randomUUID(),
  buscarTurnoAgendaPorId,
  actualizarEstadoAusenciaTurno,
  cancelarTurnoWebPorPeluquero,
  anularClientePasadaPorId,
  buscarMiembroEquipoPorId,
  listarServiciosPasadaPorNegocio,
  listarTurnosSolapadosParaPasada,
  listarHorariosPeluqueroActivos,
  listarExcepcionesEnRangoFechas,
  insertarClientePasadaCompletado,
  enviarCorreo,
};

export async function actualizarAusenciaTurnoAdmin(
  env: EnvBindings,
  auth: AuthContext,
  turnoId: string,
  input: ActualizarAusenciaTurnoInput,
  depsOverride: Partial<AgendaAccionesDeps> = {},
): Promise<{
  turno_id: string;
  estado_persistido: EstadoTurno;
  estado_efectivo: EstadoTurno;
}> {
  const deps: AgendaAccionesDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();

  const turno = await deps.buscarTurnoAgendaPorId(env, { negocioId: auth.negocioId, turnoId });
  if (!turno) throw new AgendaNoEncontradoError('El turno indicado no existe.');
  if (auth.rol !== 'admin' && turno.peluquero_id !== auth.usuarioId) {
    throw new AgendaPermisoDenegadoError();
  }
  if (turno.es_sin_reserva) {
    throw new AgendaReglaNegocioError('Los clientes de pasada no admiten estado de ausencia.');
  }

  if (input.ausente) {
    if (turno.estado !== 'confirmado') {
      throw new AgendaReglaNegocioError('Solo se pueden marcar como ausentes los turnos confirmados.');
    }
    if (Date.parse(turno.fecha_hora_inicio) > ahora.getTime()) {
      throw new AgendaReglaNegocioError(
        'No se puede marcar ausente un turno futuro que todavía no comenzó.',
      );
    }
    const ok = await deps.actualizarEstadoAusenciaTurno(env, {
      negocioId: auth.negocioId,
      turnoId: turno.id,
      estadoEsperado: 'confirmado',
      nuevoEstado: 'ausente',
    });
    if (!ok) {
      throw new AgendaReglaNegocioError('El turno cambió de estado recientemente. Actualizá la agenda.');
    }
    return { turno_id: turno.id, estado_persistido: 'ausente', estado_efectivo: 'ausente' };
  }

  if (turno.estado !== 'ausente') {
    throw new AgendaReglaNegocioError(
      'Solo se puede deshacer la ausencia en turnos marcados como ausentes.',
    );
  }

  try {
    const ok = await deps.actualizarEstadoAusenciaTurno(env, {
      negocioId: auth.negocioId,
      turnoId: turno.id,
      estadoEsperado: 'ausente',
      nuevoEstado: 'confirmado',
    });
    if (!ok) {
      throw new AgendaReglaNegocioError('El turno cambió de estado recientemente. Actualizá la agenda.');
    }
  } catch (err) {
    if (
      err instanceof TurnoConcurrencia23P01Error ||
      esErrorSolapamientoTurnoPostgres(err)
    ) {
      throw new AgendaConcurrenciaError();
    }
    throw err;
  }

  return {
    turno_id: turno.id,
    estado_persistido: 'confirmado',
    estado_efectivo: resolverEstadoEfectivoTurno(
      { estado: 'confirmado', fecha_hora_fin: turno.fecha_hora_fin },
      ahora,
    ),
  };
}

export async function cancelarTurnoAgendaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  nombreComercial: string,
  turnoId: string,
  input: CancelarTurnoAgendaInput,
  depsOverride: Partial<AgendaAccionesDeps> = {},
): Promise<{
  turno_id: string;
  estado_persistido: 'cancelado_por_peluquero';
  correo_enviado: boolean;
}> {
  const deps: AgendaAccionesDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();

  const turno = await deps.buscarTurnoAgendaPorId(env, { negocioId: auth.negocioId, turnoId });
  if (!turno) throw new AgendaNoEncontradoError('El turno indicado no existe.');
  if (auth.rol !== 'admin' && turno.peluquero_id !== auth.usuarioId) {
    throw new AgendaPermisoDenegadoError();
  }

  if (turno.es_sin_reserva) {
    if (turno.estado !== 'completado') {
      throw new AgendaReglaNegocioError('Este cliente de pasada ya fue anulado previamente.');
    }
    const anulado = await deps.anularClientePasadaPorId(env, {
      negocioId: auth.negocioId,
      turnoId: turno.id,
      motivoInterno: input.motivo,
    });
    if (!anulado) throw new AgendaReglaNegocioError('No se pudo anular el registro.');
    return { turno_id: turno.id, estado_persistido: 'cancelado_por_peluquero', correo_enviado: false };
  }

  if (turno.estado !== 'confirmado') {
    throw new AgendaReglaNegocioError('Solo se pueden cancelar turnos que se encuentren confirmados.');
  }

  const cancelado = await deps.cancelarTurnoWebPorPeluquero(env, {
    negocioId: auth.negocioId,
    turnoId: turno.id,
    motivoInterno: input.motivo,
    nuevoToken: deps.generarToken(),
    ahoraIso: ahora.toISOString(),
  });
  if (!cancelado) {
    throw new AgendaReglaNegocioError('El turno ya no se encuentra confirmado. Actualizá la agenda.');
  }

  let correoEnviado = false;
  const correoCliente = turno.cliente?.correo?.trim();
  if (turno.cliente && correoCliente && deps.origin) {
    try {
      const inicioCordoba = obtenerFechaHoraCordoba(turno.fecha_hora_inicio);
      const finCordoba = obtenerFechaHoraCordoba(turno.fecha_hora_fin);
      const mensaje = construirCorreoCancelacionPorExcepcion({
        origin: deps.origin,
        nombreNegocio: nombreComercial,
        whatsappNegocio: deps.whatsappNegocio ?? null,
        replyToCorreo: deps.replyToCorreo ?? null,
        destinatarioCorreo: correoCliente,
        nombreCliente: `${turno.cliente.nombre} ${turno.cliente.apellido}`.trim() || 'Cliente',
        servicioNombre: turno.servicio.nombre,
        profesionalNombre: `${turno.peluquero.nombre} ${turno.peluquero.apellido}`.trim(),
        fecha: inicioCordoba.fecha,
        horaInicio: inicioCordoba.hora,
        horaFin: finCordoba.hora,
      });
      correoEnviado = (await deps.enviarCorreo(env, mensaje)).ok;
    } catch (err) {
      console.error('[agendaAccionesService] Error controlado enviando aviso de cancelación:', err);
    }
  }

  return {
    turno_id: turno.id,
    estado_persistido: 'cancelado_por_peluquero',
    correo_enviado: correoEnviado,
  };
}

export async function registrarClientePasadaAdmin(
  env: EnvBindings,
  auth: AuthContext,
  input: CrearClientePasadaInput,
  depsOverride: Partial<AgendaAccionesDeps> = {},
): Promise<{ turno: TurnoAgendaAdminItem }> {
  const deps: AgendaAccionesDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();

  const peluqueroId =
    auth.rol !== 'admin'
      ? auth.usuarioId
      : (input.peluquero_id ?? (auth.esPeluquero ? auth.usuarioId : null));

  if (!peluqueroId) {
    throw new AgendaReglaNegocioError('Seleccioná el profesional que atenderá al cliente de pasada.');
  }

  const profesional = await deps.buscarMiembroEquipoPorId(env, auth.negocioId, peluqueroId);
  if (!profesional || !profesional.es_peluquero) {
    throw new AgendaNoEncontradoError('El profesional seleccionado no existe o no atiende turnos.');
  }
  if (!profesional.activo) {
    throw new AgendaReglaNegocioError('El profesional seleccionado se encuentra inactivo.');
  }

  const serviciosHabilitados = await deps.listarServiciosPasadaPorNegocio(env, {
    negocioId: auth.negocioId,
    peluquerosActivosIds: new Set([peluqueroId]),
    filtrarPeluqueroId: peluqueroId,
  });
  const servicio = serviciosHabilitados.find((s) => s.id === input.servicio_id);
  if (!servicio) {
    throw new AgendaReglaNegocioError(
      'El servicio elegido no está activo o no está asignado a este profesional.',
    );
  }

  const inicioMs = ahora.getTime();
  const finMs = inicioMs + servicio.duracion_minutos * 60_000;
  const inicioIso = new Date(inicioMs).toISOString();
  const finIso = new Date(finMs).toISOString();
  const inicioCordoba = obtenerFechaHoraCordoba(inicioIso);
  const finCordoba = obtenerFechaHoraCordoba(finIso);

  const confirmadoPorUsuario = Boolean(
    input.confirmar_advertencias || input.confirmar_solapamiento,
  );

  if (!confirmadoPorUsuario) {
    const [turnosSolapados, horariosPeluquero, excepcionesHoy] = await Promise.all([
      deps.listarTurnosSolapadosParaPasada(env, {
        negocioId: auth.negocioId,
        peluqueroId,
        ahoraIso: inicioIso,
        finPasadaIso: finIso,
      }),
      deps.listarHorariosPeluqueroActivos(env, auth.negocioId, peluqueroId),
      deps.listarExcepcionesEnRangoFechas(env, {
        negocioId: auth.negocioId,
        fechaInicio: inicioCordoba.fecha,
        fechaFin: inicioCordoba.fecha,
      }),
    ]);

    const advertencia = evaluarAdvertenciasClientePasada({
      peluqueroId,
      nombreProfesional: `${profesional.nombre} ${profesional.apellido}`.trim(),
      ahora,
      duracionMinutos: servicio.duracion_minutos,
      turnosSolapados,
      horariosPeluquero,
      excepcionesHoy,
    });
    if (advertencia) {
      throw advertencia;
    }
  }

  const creado = await deps.insertarClientePasadaCompletado(env, {
    negocioId: auth.negocioId,
    peluqueroId,
    servicioId: servicio.id,
    fechaHoraInicioIso: inicioIso,
    fechaHoraFinIso: finIso,
    precioHistorico: servicio.precio_actual,
    duracionMinutosHistorica: servicio.duracion_minutos,
  });

  return {
    turno: {
      id: creado.id,
      fecha_cordoba: inicioCordoba.fecha,
      hora_inicio_cordoba: inicioCordoba.hora,
      hora_fin_cordoba: finCordoba.hora,
      fecha_hora_inicio: inicioIso,
      fecha_hora_fin: finIso,
      estado_persistido: 'completado',
      estado_efectivo: 'completado',
      es_sin_reserva: true,
      precio_historico: servicio.precio_actual,
      duracion_minutos_historica: servicio.duracion_minutos,
      motivo_cancelacion: null,
      peluquero: { id: profesional.id, nombre: profesional.nombre, apellido: profesional.apellido },
      servicio: { id: servicio.id, nombre: servicio.nombre },
      cliente: null,
      ausencias_previas: 0,
      whatsapp_url: null,
    },
  };
}
