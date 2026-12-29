import type {
  ReprogramacionTurnoAutogestionData,
  ReprogramarTurnoPublicoInput,
} from '../../../shared/schemas/turnosAutogestion';
import { obtenerInsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import {
  buscarTurnoAutogestionPorToken,
  reprogramarTurnoAtomico,
} from '../repositories/turnosAutogestionRepository';
import {
  esErrorSolapamientoTurnoPostgres,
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
  asignarPeluqueroOptimo,
  calcularDisponibilidad,
  obtenerDiaSemanaCordoba,
} from './disponibilidad';
import {
  AutogestionRestriccionError,
  construirMensajeRestriccion,
  evaluarAutogestionTurno,
  exigirTurnoVigente,
  mapearTurnoAutogestionItem,
  NegocioNoActivoError,
  TokenInvalidoOExpiradoError,
} from './turnosAutogestionReglas';
import {
  ReservaConflictoHorarioError,
  ReservaNoEncontradaError,
  ReservaValidacionNegocioError,
} from './turnosPublicosService';

export interface ReprogramarTurnoDeps {
  ahora?: Date;
  origin?: string;
  generarToken: () => string;
  buscarTurnoAutogestionPorToken: typeof buscarTurnoAutogestionPorToken;
  obtenerInsumosDisponibilidadNegocio: typeof obtenerInsumosDisponibilidadNegocio;
  reprogramarTurnoAtomico: typeof reprogramarTurnoAtomico;
  enviarCorreo: typeof enviarCorreo;
}

const DEFAULT_DEPS: ReprogramarTurnoDeps = {
  generarToken: () => crypto.randomUUID(),
  buscarTurnoAutogestionPorToken,
  obtenerInsumosDisponibilidadNegocio,
  reprogramarTurnoAtomico,
  enviarCorreo,
};

/**
 * `POST /api/public/turnos/:token/reprogramar` — solo con negocio activo. Revalida la disponibilidad
 * real excluyendo el propio turno, conserva precio/duración congelados, rota el token y reenvía la
 * Plantilla A (`esReprogramacion: true`) sin fallar si el correo no sale.
 */
export async function reprogramarTurnoAutogestion(
  env: EnvBindings,
  tenant: NegocioTenant,
  token: string,
  input: ReprogramarTurnoPublicoInput,
  depsOverride: Partial<ReprogramarTurnoDeps> = {},
): Promise<ReprogramacionTurnoAutogestionData> {
  const deps: ReprogramarTurnoDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();

  if (tenant.estado_suscripcion === 'baja') {
    throw new NegocioNoActivoError('SITIO_SUSPENDIDO');
  }
  if (tenant.estado_suscripcion === 'pausado') {
    throw new NegocioNoActivoError('REPROGRAMACION_NO_DISPONIBLE');
  }

  const turno = exigirTurnoVigente(
    await deps.buscarTurnoAutogestionPorToken(env, {
      negocioId: tenant.id,
      token,
    }),
    ahora,
  );

  const margen = Number(tenant.margen_cancelacion_horas);
  const evaluacion = evaluarAutogestionTurno({
    fechaHoraInicioIso: turno.fecha_hora_inicio,
    cantidadReprogramaciones: turno.cantidad_reprogramaciones,
    margenCancelacionHoras: margen,
    estadoNegocio: tenant.estado_suscripcion,
    ahora,
  });
  if (
    !evaluacion.puede_reprogramar &&
    evaluacion.motivo_restriccion_reprogramacion
  ) {
    throw new AutogestionRestriccionError(
      evaluacion.motivo_restriccion_reprogramacion,
      construirMensajeRestriccion(
        evaluacion.motivo_restriccion_reprogramacion,
        margen,
      ),
    );
  }

  if (input.fecha < obtenerHoyCordoba(ahora)) {
    throw new ReservaValidacionNegocioError(
      'No se pueden reprogramar turnos hacia fechas pasadas.',
      'FECHA_PASADA',
    );
  }

  const insumos = await deps.obtenerInsumosDisponibilidadNegocio(env, {
    negocioId: tenant.id,
    fecha: input.fecha,
    diaSemana: obtenerDiaSemanaCordoba(input.fecha),
    servicioId: turno.servicio_id,
    rangoDiaInicioUtcIso: cordobaLocalAIsoUtc(input.fecha, '00:00'),
    rangoDiaFinUtcIso: cordobaLocalAIsoUtc(
      sumarDiasCalendario(input.fecha, 1),
      '00:00',
    ),
  });

  if (!insumos.serviciosActivos.some((s) => s.id === turno.servicio_id)) {
    throw new ReservaValidacionNegocioError(
      'El servicio de este turno ya no está disponible para reprogramar. Comunicate con el local.',
      'SERVICIO_NO_DISPONIBLE',
    );
  }

  const peluquerosHabilitados = insumos.peluquerosActivos.filter((p) =>
    insumos.peluqueroIdsDelServicio.has(p.id),
  );

  if (input.peluquero_id !== null) {
    if (!insumos.peluquerosActivos.some((p) => p.id === input.peluquero_id)) {
      throw new ReservaNoEncontradaError(
        'El profesional seleccionado no existe o no se encuentra activo.',
      );
    }
    if (!peluquerosHabilitados.some((p) => p.id === input.peluquero_id)) {
      throw new ReservaValidacionNegocioError(
        'El profesional seleccionado no realiza el servicio elegido.',
        'PELUQUERO_NO_HABILITADO',
      );
    }
  }

  // El propio turno no debe bloquear la nueva franja (p. ej. reprogramar el mismo día).
  const turnosSinPropio = insumos.turnosConfirmadosRango.filter(
    (t) => t.id !== turno.id,
  );

  const disponibilidad = calcularDisponibilidad({
    fecha: input.fecha,
    duracionMinutos: turno.duracion_minutos_historica,
    peluquerosHabilitadosIds: peluquerosHabilitados.map((p) => p.id),
    horariosPeluquero: insumos.horariosPeluqueroDia,
    excepciones: insumos.excepcionesFecha,
    turnos: turnosSinPropio,
    peluqueroId: input.peluquero_id,
    duracionMinimaServicioMinutos: Math.min(
      ...insumos.serviciosActivos.map((s) => s.duracion_minutos),
    ),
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
          turnos: turnosSinPropio,
        });
  const peluqueroAsignado = peluqueroAsignadoId
    ? peluquerosHabilitados.find((p) => p.id === peluqueroAsignadoId)
    : undefined;
  if (!peluqueroAsignado) {
    throw new ReservaConflictoHorarioError();
  }

  const nuevoToken = deps.generarToken();
  let actualizado;
  try {
    actualizado = await deps.reprogramarTurnoAtomico(env, {
      negocioId: tenant.id,
      turnoId: turno.id,
      tokenActual: token,
      nuevoToken,
      cantidadReprogramacionesActual: turno.cantidad_reprogramaciones,
      peluqueroId: peluqueroAsignado.id,
      fechaHoraInicioIso: slot.fecha_hora_inicio,
      fechaHoraFinIso: slot.fecha_hora_fin,
    });
  } catch (err) {
    if (
      err instanceof TurnoConcurrencia23P01Error ||
      esErrorSolapamientoTurnoPostgres(err)
    ) {
      throw new ReservaConflictoHorarioError(
        'Otra persona acaba de reservar ese horario. Elegí otro turno disponible.',
      );
    }
    throw err;
  }

  if (!actualizado) {
    // Otra petición ya rotó el token o modificó el turno: este enlace dejó de ser válido.
    throw new TokenInvalidoOExpiradoError(410);
  }

  const turnoActualizado = {
    ...turno,
    peluquero_id: peluqueroAsignado.id,
    peluquero: peluqueroAsignado,
    fecha_hora_inicio: actualizado.fecha_hora_inicio,
    fecha_hora_fin: actualizado.fecha_hora_fin,
    cantidad_reprogramaciones: actualizado.cantidad_reprogramaciones,
    token_autogestion: actualizado.token_autogestion,
  };

  let correoEnviado = false;
  try {
    if (turno.cliente?.correo) {
      const origin =
        deps.origin?.trim() ||
        (tenant.dominio_personalizado
          ? `https://${tenant.dominio_personalizado}`
          : `https://${tenant.subdominio_prueba}`);
      const resultado = await deps.enviarCorreo(
        env,
        construirCorreoConfirmacionTurno({
          origin,
          esReprogramacion: true,
          nombreNegocio: tenant.nombre_comercial,
          direccionNegocio: tenant.direccion,
          replyToCorreo: tenant.correo_contacto,
          margenCancelacionHoras: margen,
          destinatarioCorreo: turno.cliente.correo,
          nombreCliente:
            `${turno.cliente.nombre} ${turno.cliente.apellido}`.trim(),
          servicioNombre: turno.servicio.nombre,
          duracionMinutos: turno.duracion_minutos_historica,
          profesionalNombre:
            `${peluqueroAsignado.nombre} ${peluqueroAsignado.apellido}`.trim(),
          fecha: input.fecha,
          horaInicio: slot.hora_inicio,
          horaFin: slot.hora_fin,
          precioHistorico: turno.precio_historico,
          tokenAutogestion: actualizado.token_autogestion,
        }),
      );
      correoEnviado = resultado.ok;
    }
  } catch (err) {
    console.error(
      '[turnosReprogramacionService] Error controlado al reenviar correo de reprogramación:',
      err,
    );
  }

  return {
    turno: mapearTurnoAutogestionItem(turnoActualizado),
    token_autogestion: actualizado.token_autogestion,
    ruta_autogestion: `/turno/${actualizado.token_autogestion}`,
    correo_enviado: correoEnviado,
  };
}
