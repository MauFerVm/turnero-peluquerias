import type {
  CrearTurnoPublicoInput,
  ReservaPublicaCreadaData,
} from '../../../shared/schemas/turnosPublicos';
import {
  actualizarContactoClientePorId,
  buscarClientesActivosPorCorreoOCelular,
  insertarClienteNegocio,
} from '../repositories/clientesRepository';
import { obtenerInsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import {
  contarTurnosActivosDeClientes,
  esErrorSolapamientoTurnoPostgres,
  insertarTurnoPublicoConfirmado,
  TurnoConcurrencia23P01Error,
} from '../repositories/turnosPublicosRepository';
import type { EnvBindings, NegocioTenant } from '../types';
import { enviarCorreo } from '../utils/email';
import { construirCorreoConfirmacionTurno } from '../utils/emailTemplates';
import {
  cordobaLocalAIsoUtc,
  obtenerHoyCordoba,
  sumarDiasCalendario,
} from '../utils/timezone';
import {
  type AccionClienteReserva,
  materializarClienteReserva,
  resolverAccionClienteReserva,
} from './clientesReservaService';
import {
  asignarPeluqueroOptimo,
  calcularDisponibilidad,
  obtenerDiaSemanaCordoba,
} from './disponibilidad';

export { type AccionClienteReserva, resolverAccionClienteReserva };

export class ReservaNoEncontradaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ReservaNoEncontradaError';
  }
}

export class ReservaValidacionNegocioError extends Error {
  readonly codigo: string;

  constructor(mensaje: string, codigo = 'RESERVA_INVALIDA') {
    super(mensaje);
    this.name = 'ReservaValidacionNegocioError';
    this.codigo = codigo;
  }
}

export class ReservaConflictoHorarioError extends Error {
  readonly codigo = 'HORARIO_NO_DISPONIBLE';

  constructor(
    mensaje = 'El horario seleccionado ya no está disponible. Elegí otro turno disponible.',
  ) {
    super(mensaje);
    this.name = 'ReservaConflictoHorarioError';
  }
}

export interface CrearReservaPublicaDeps {
  ahora?: Date;
  origin?: string;
  generarTokenAutogestion: () => string;
  obtenerInsumosDisponibilidadNegocio: typeof obtenerInsumosDisponibilidadNegocio;
  buscarClientesActivosPorCorreoOCelular: typeof buscarClientesActivosPorCorreoOCelular;
  contarTurnosActivosDeClientes: typeof contarTurnosActivosDeClientes;
  insertarClienteNegocio: typeof insertarClienteNegocio;
  actualizarContactoClientePorId: typeof actualizarContactoClientePorId;
  insertarTurnoPublicoConfirmado: typeof insertarTurnoPublicoConfirmado;
  enviarCorreo: typeof enviarCorreo;
}

const DEFAULT_DEPS: CrearReservaPublicaDeps = {
  generarTokenAutogestion: () => crypto.randomUUID(),
  obtenerInsumosDisponibilidadNegocio,
  buscarClientesActivosPorCorreoOCelular,
  contarTurnosActivosDeClientes,
  insertarClienteNegocio,
  actualizarContactoClientePorId,
  insertarTurnoPublicoConfirmado,
  enviarCorreo,
};

export async function crearReservaPublica(
  env: EnvBindings,
  tenant: NegocioTenant,
  input: CrearTurnoPublicoInput,
  depsOverride: Partial<CrearReservaPublicaDeps> = {},
): Promise<ReservaPublicaCreadaData> {
  const deps: CrearReservaPublicaDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  const hoyCordoba = obtenerHoyCordoba(ahora);

  if (input.fecha < hoyCordoba) {
    throw new ReservaValidacionNegocioError(
      'No se pueden realizar reservas en fechas pasadas.',
      'FECHA_PASADA',
    );
  }

  const diaSemana = obtenerDiaSemanaCordoba(input.fecha);
  const rangoDiaInicioUtcIso = cordobaLocalAIsoUtc(input.fecha, '00:00');
  const rangoDiaFinUtcIso = cordobaLocalAIsoUtc(
    sumarDiasCalendario(input.fecha, 1),
    '00:00',
  );

  const insumos = await deps.obtenerInsumosDisponibilidadNegocio(env, {
    negocioId: tenant.id,
    fecha: input.fecha,
    diaSemana,
    servicioId: input.servicio_id,
    rangoDiaInicioUtcIso,
    rangoDiaFinUtcIso,
  });

  const servicio = insumos.serviciosActivos.find(
    (s) => s.id === input.servicio_id,
  );
  if (!servicio) {
    throw new ReservaNoEncontradaError(
      'El servicio seleccionado no existe o no se encuentra disponible.',
    );
  }

  const peluquerosHabilitados = insumos.peluquerosActivos.filter((p) =>
    insumos.peluqueroIdsDelServicio.has(p.id),
  );

  if (input.peluquero_id !== null) {
    const existeEnEquipoActivo = insumos.peluquerosActivos.some(
      (p) => p.id === input.peluquero_id,
    );
    if (!existeEnEquipoActivo) {
      throw new ReservaNoEncontradaError(
        'El profesional seleccionado no existe o no se encuentra activo.',
      );
    }

    const habilitadoParaServicio = peluquerosHabilitados.some(
      (p) => p.id === input.peluquero_id,
    );
    if (!habilitadoParaServicio) {
      throw new ReservaValidacionNegocioError(
        'El profesional seleccionado no realiza el servicio elegido.',
        'PELUQUERO_NO_HABILITADO',
      );
    }
  }

  if (peluquerosHabilitados.length === 0) {
    throw new ReservaConflictoHorarioError(
      'No hay profesionales disponibles para este servicio en el horario seleccionado.',
    );
  }

  const duracionMinimaLocal = Math.min(
    ...insumos.serviciosActivos.map((s) => s.duracion_minutos),
  );

  const disponibilidad = calcularDisponibilidad({
    fecha: input.fecha,
    duracionMinutos: servicio.duracion_minutos,
    peluquerosHabilitadosIds: peluquerosHabilitados.map((p) => p.id),
    horariosPeluquero: insumos.horariosPeluqueroDia,
    excepciones: insumos.excepcionesFecha,
    turnos: insumos.turnosConfirmadosRango,
    peluqueroId: input.peluquero_id,
    duracionMinimaServicioMinutos: duracionMinimaLocal,
    duracionesServiciosPorPeluquero: insumos.duracionesServiciosPorPeluquero,
    ahora,
  });

  const slot = disponibilidad.slots.find(
    (s) => s.hora_inicio === input.hora_inicio,
  );
  if (!slot || slot.peluqueros_disponibles_ids.length === 0) {
    throw new ReservaConflictoHorarioError();
  }

  const peluqueroAsignadoId =
    input.peluquero_id !== null
      ? slot.peluqueros_disponibles_ids.includes(input.peluquero_id)
        ? input.peluquero_id
        : null
      : asignarPeluqueroOptimo({
          fecha: input.fecha,
          horaInicio: slot.hora_inicio,
          horaFin: slot.hora_fin,
          peluquerosDisponiblesIds: slot.peluqueros_disponibles_ids,
          turnos: insumos.turnosConfirmadosRango,
        });

  const peluqueroAsignado = peluqueroAsignadoId
    ? peluquerosHabilitados.find((p) => p.id === peluqueroAsignadoId)
    : undefined;

  if (!peluqueroAsignado) {
    throw new ReservaConflictoHorarioError();
  }

  const clientesCoincidentes = await deps.buscarClientesActivosPorCorreoOCelular(
    env,
    {
      negocioId: tenant.id,
      correo: input.correo,
      celular: input.celular,
    },
  );

  if (tenant.max_turnos_activos_cliente !== null) {
    const activosCount =
      clientesCoincidentes.length > 0
        ? await deps.contarTurnosActivosDeClientes(env, {
            negocioId: tenant.id,
            clienteIds: clientesCoincidentes.map((c) => c.id),
            ahoraIso: ahora.toISOString(),
          })
        : 0;

    if (activosCount >= tenant.max_turnos_activos_cliente) {
      const limite = tenant.max_turnos_activos_cliente;
      throw new ReservaValidacionNegocioError(
        limite === 1
          ? 'Ya tenés 1 turno activo reservado. Para agendar otro, primero cancelá o reprogramá tu turno vigente.'
          : `Alcanzaste el límite de ${limite} turnos activos simultáneos. Para agendar otro, cancelá o esperá a completar alguno de tus turnos vigentes.`,
        'MAX_TURNOS_ACTIVOS_ALCANZADO',
      );
    }
  }

  const accionCliente = resolverAccionClienteReserva(
    input,
    clientesCoincidentes,
  );
  const clienteFinal = await materializarClienteReserva(
    env,
    tenant.id,
    input,
    accionCliente,
    deps,
  );

  const tokenAutogestion = deps.generarTokenAutogestion();

  let turnoInsertado;
  try {
    turnoInsertado = await deps.insertarTurnoPublicoConfirmado(env, {
      negocioId: tenant.id,
      peluqueroId: peluqueroAsignado.id,
      servicioId: servicio.id,
      clienteId: clienteFinal.id,
      fechaHoraInicioIso: slot.fecha_hora_inicio,
      fechaHoraFinIso: slot.fecha_hora_fin,
      precioHistorico: servicio.precio_actual,
      duracionMinutosHistorica: servicio.duracion_minutos,
      tokenAutogestion,
    });
  } catch (err) {
    if (
      err instanceof TurnoConcurrencia23P01Error ||
      esErrorSolapamientoTurnoPostgres(err)
    ) {
      throw new ReservaConflictoHorarioError(
        err instanceof TurnoConcurrencia23P01Error
          ? err.message
          : 'Otra persona acaba de reservar ese horario. Elegí otro turno disponible.',
      );
    }
    throw err;
  }

  const originBase =
    deps.origin?.trim() ||
    (tenant.dominio_personalizado
      ? `https://${tenant.dominio_personalizado}`
      : `https://${tenant.subdominio_prueba}`);

  let correoEnviado = false;
  try {
    const mensajeConfirmacion = construirCorreoConfirmacionTurno({
      origin: originBase,
      esReprogramacion: false,
      nombreNegocio: tenant.nombre_comercial,
      direccionNegocio: tenant.direccion,
      replyToCorreo: tenant.correo_contacto,
      margenCancelacionHoras: Number(tenant.margen_cancelacion_horas),
      destinatarioCorreo: clienteFinal.correo,
      nombreCliente: `${clienteFinal.nombre} ${clienteFinal.apellido}`.trim(),
      servicioNombre: servicio.nombre,
      duracionMinutos: turnoInsertado.duracion_minutos_historica,
      profesionalNombre:
        `${peluqueroAsignado.nombre} ${peluqueroAsignado.apellido}`.trim(),
      fecha: input.fecha,
      horaInicio: slot.hora_inicio,
      horaFin: slot.hora_fin,
      precioHistorico: turnoInsertado.precio_historico,
      tokenAutogestion: turnoInsertado.token_autogestion,
    });
    const resultadoEmail = await deps.enviarCorreo(env, mensajeConfirmacion);
    correoEnviado = resultadoEmail.ok;
  } catch (err) {
    console.error(
      '[turnosPublicosService] Error controlado al enviar confirmación de reserva:',
      err,
    );
    correoEnviado = false;
  }

  return {
    correo_enviado: correoEnviado,
    turno: {
      id: turnoInsertado.id,
      fecha: input.fecha,
      hora_inicio: slot.hora_inicio,
      hora_fin: slot.hora_fin,
      fecha_hora_inicio: turnoInsertado.fecha_hora_inicio,
      fecha_hora_fin: turnoInsertado.fecha_hora_fin,
      estado: 'confirmado',
      precio_historico: turnoInsertado.precio_historico,
      duracion_minutos_historica: turnoInsertado.duracion_minutos_historica,
      token_autogestion: turnoInsertado.token_autogestion,
      ruta_autogestion: `/turno/${turnoInsertado.token_autogestion}`,
      peluquero: {
        id: peluqueroAsignado.id,
        nombre: peluqueroAsignado.nombre,
        apellido: peluqueroAsignado.apellido,
      },
      servicio: { id: servicio.id, nombre: servicio.nombre },
      cliente: {
        id: clienteFinal.id,
        nombre: clienteFinal.nombre,
        apellido: clienteFinal.apellido,
        correo: clienteFinal.correo,
        celular: clienteFinal.celular,
      },
      margen_cancelacion_horas: Number(tenant.margen_cancelacion_horas),
    },
  };
}
