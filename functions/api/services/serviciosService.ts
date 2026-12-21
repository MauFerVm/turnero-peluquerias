import type {
  ActualizarServicioInput,
  CrearServicioInput,
  ServicioItem,
} from '../../../shared/schemas/servicios';
import {
  actualizarServicioPorId,
  eliminarServicioSoftDelete,
  insertarServicio,
  listarServiciosPorNegocio,
  vincularServicioAPeluquero,
} from '../repositories/serviciosRepository';
import { listarIdsPeluquerosActivosPorNegocio } from '../repositories/usuariosRepository';
import type { EnvBindings } from '../types';

export interface CrearServicioResultado {
  servicio: ServicioItem;
  vinculadoAutomaticamente: boolean;
}

export type ServicioMutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 404; error: string };

export async function obtenerServiciosNegocio(
  env: EnvBindings,
  negocioId: string,
): Promise<ServicioItem[]> {
  return listarServiciosPorNegocio(env, negocioId);
}

/**
 * Crea un servicio en el catálogo del negocio y, si el local cuenta exactamente
 * con 1 único peluquero activo (`es_peluquero = true`, `activo = true`,
 * `eliminado_el IS NULL`, incluyendo al `admin` mixto), lo vincula automáticamente
 * en `peluquero_servicios`.
 */
export async function crearServicioNegocio(
  env: EnvBindings,
  negocioId: string,
  input: CrearServicioInput,
): Promise<CrearServicioResultado> {
  const servicio = await insertarServicio(env, negocioId, input);
  const peluquerosActivosIds = await listarIdsPeluquerosActivosPorNegocio(
    env,
    negocioId,
  );

  let vinculadoAutomaticamente = false;
  if (peluquerosActivosIds.length === 1) {
    await vincularServicioAPeluquero(
      env,
      negocioId,
      peluquerosActivosIds[0]!,
      servicio.id,
    );
    vinculadoAutomaticamente = true;
  }

  return {
    servicio,
    vinculadoAutomaticamente,
  };
}

export async function actualizarServicioNegocio(
  env: EnvBindings,
  negocioId: string,
  servicioId: string,
  patch: ActualizarServicioInput,
): Promise<ServicioMutationResult<ServicioItem>> {
  const actualizado = await actualizarServicioPorId(
    env,
    negocioId,
    servicioId,
    patch,
  );

  if (!actualizado) {
    return {
      ok: false,
      status: 404,
      error: 'El servicio solicitado no existe o ya fue eliminado.',
    };
  }

  return {
    ok: true,
    data: actualizado,
  };
}

export async function eliminarServicioNegocio(
  env: EnvBindings,
  negocioId: string,
  servicioId: string,
): Promise<ServicioMutationResult<{ id: string }>> {
  const eliminado = await eliminarServicioSoftDelete(
    env,
    negocioId,
    servicioId,
  );

  if (!eliminado) {
    return {
      ok: false,
      status: 404,
      error: 'El servicio solicitado no existe o ya fue eliminado.',
    };
  }

  return {
    ok: true,
    data: { id: servicioId },
  };
}
