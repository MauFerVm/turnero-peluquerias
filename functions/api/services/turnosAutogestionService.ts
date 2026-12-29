import type {
  CancelacionTurnoAutogestionData,
  TurnoAutogestionData,
} from '../../../shared/schemas/turnosAutogestion';
import { MAX_REPROGRAMACIONES_POR_TURNO } from '../../../shared/schemas/turnosAutogestion';
import {
  buscarTurnoAutogestionPorToken,
  cancelarTurnoPorCliente,
} from '../repositories/turnosAutogestionRepository';
import type { EnvBindings, NegocioTenant } from '../types';
import {
  AutogestionRestriccionError,
  construirMensajeRestriccion,
  evaluarAutogestionTurno,
  exigirTurnoVigente,
  mapearTurnoAutogestionItem,
  NegocioNoActivoError,
  TokenInvalidoOExpiradoError,
} from './turnosAutogestionReglas';

export {
  AutogestionRestriccionError,
  NegocioNoActivoError,
  TokenInvalidoOExpiradoError,
};

export interface AutogestionDeps {
  ahora?: Date;
  generarToken: () => string;
  buscarTurnoAutogestionPorToken: typeof buscarTurnoAutogestionPorToken;
  cancelarTurnoPorCliente: typeof cancelarTurnoPorCliente;
}

const DEFAULT_DEPS: AutogestionDeps = {
  generarToken: () => crypto.randomUUID(),
  buscarTurnoAutogestionPorToken,
  cancelarTurnoPorCliente,
};

function exigirNegocioNoDadoDeBaja(tenant: NegocioTenant): void {
  if (tenant.estado_suscripcion === 'baja') {
    throw new NegocioNoActivoError('SITIO_SUSPENDIDO');
  }
}

/** `GET /api/public/turnos/:token` — válido con negocio activo o pausado; bloqueado en `baja`. */
export async function consultarTurnoAutogestion(
  env: EnvBindings,
  tenant: NegocioTenant,
  token: string,
  depsOverride: Partial<AutogestionDeps> = {},
): Promise<TurnoAutogestionData> {
  const deps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  exigirNegocioNoDadoDeBaja(tenant);

  const fila = exigirTurnoVigente(
    await deps.buscarTurnoAutogestionPorToken(env, {
      negocioId: tenant.id,
      token,
    }),
    ahora,
  );

  const margen = Number(tenant.margen_cancelacion_horas);
  const evaluacion = evaluarAutogestionTurno({
    fechaHoraInicioIso: fila.fecha_hora_inicio,
    cantidadReprogramaciones: fila.cantidad_reprogramaciones,
    margenCancelacionHoras: margen,
    estadoNegocio: tenant.estado_suscripcion,
    ahora,
  });

  return {
    turno: mapearTurnoAutogestionItem(fila),
    negocio: {
      nombre_comercial: tenant.nombre_comercial,
      direccion: tenant.direccion,
      whatsapp: tenant.whatsapp,
      url_google_maps: tenant.url_google_maps,
    },
    negocio_pausado: evaluacion.negocio_pausado,
    margen_cancelacion_horas: margen,
    max_reprogramaciones: MAX_REPROGRAMACIONES_POR_TURNO,
    reprogramaciones_restantes: evaluacion.reprogramaciones_restantes,
    puede_cancelar: evaluacion.puede_cancelar,
    puede_reprogramar: evaluacion.puede_reprogramar,
    motivo_restriccion_cancelacion: evaluacion.motivo_restriccion_cancelacion,
    motivo_restriccion_reprogramacion:
      evaluacion.motivo_restriccion_reprogramacion,
  };
}

/** `POST /api/public/turnos/:token/cancelar` — permitido con negocio pausado; rota el token al cancelar. */
export async function cancelarTurnoAutogestion(
  env: EnvBindings,
  tenant: NegocioTenant,
  token: string,
  depsOverride: Partial<AutogestionDeps> = {},
): Promise<CancelacionTurnoAutogestionData> {
  const deps = { ...DEFAULT_DEPS, ...depsOverride };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  exigirNegocioNoDadoDeBaja(tenant);

  const fila = exigirTurnoVigente(
    await deps.buscarTurnoAutogestionPorToken(env, {
      negocioId: tenant.id,
      token,
    }),
    ahora,
  );

  const margen = Number(tenant.margen_cancelacion_horas);
  const evaluacion = evaluarAutogestionTurno({
    fechaHoraInicioIso: fila.fecha_hora_inicio,
    cantidadReprogramaciones: fila.cantidad_reprogramaciones,
    margenCancelacionHoras: margen,
    estadoNegocio: tenant.estado_suscripcion,
    ahora,
  });

  if (!evaluacion.puede_cancelar && evaluacion.motivo_restriccion_cancelacion) {
    throw new AutogestionRestriccionError(
      evaluacion.motivo_restriccion_cancelacion,
      construirMensajeRestriccion(
        evaluacion.motivo_restriccion_cancelacion,
        margen,
      ),
    );
  }

  const cancelado = await deps.cancelarTurnoPorCliente(env, {
    negocioId: tenant.id,
    turnoId: fila.id,
    tokenActual: token,
    nuevoToken: deps.generarToken(),
    ahoraIso: ahora.toISOString(),
  });

  if (!cancelado) {
    throw new TokenInvalidoOExpiradoError(410);
  }

  return {
    estado: 'cancelado_por_cliente',
    cancelado_el: ahora.toISOString(),
    mensaje: 'Tu turno fue cancelado correctamente.',
  };
}
