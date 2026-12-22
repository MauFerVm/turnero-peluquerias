import type {
  ActualizarServicioInput,
  CrearServicioInput,
  ServicioItem,
} from '../../../../shared/schemas/servicios';
import {
  type ApiCallResult,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

export type { ApiCallResult };

interface ListarServiciosResponse {
  ok: boolean;
  servicios?: ServicioItem[];
  error?: string;
}

interface MutarServicioResponse {
  ok: boolean;
  servicio?: ServicioItem;
  vinculado_automaticamente?: boolean;
  mensaje?: string;
  error?: string;
}

export function listarServiciosApi(
  signal?: AbortSignal,
): Promise<ServicioItem[]> {
  return apiGet<ListarServiciosResponse, ServicioItem[]>(
    '/api/admin/servicios',
    {
      signal,
      extract: (res) => res.servicios,
    },
  );
}

export function crearServicioApi(payload: CrearServicioInput): Promise<
  ApiCallResult<{
    servicio: ServicioItem;
    vinculadoAutomaticamente: boolean;
  }>
> {
  return apiMutate<
    MutarServicioResponse,
    { servicio: ServicioItem; vinculadoAutomaticamente: boolean }
  >('/api/admin/servicios', {
    method: 'POST',
    body: payload,
    extract: (res) =>
      res.servicio
        ? {
            servicio: res.servicio,
            vinculadoAutomaticamente: Boolean(res.vinculado_automaticamente),
          }
        : undefined,
    fallbackError: 'No se pudo crear el servicio.',
  });
}

export function actualizarServicioApi(
  servicioId: string,
  payload: ActualizarServicioInput,
  fallbackError = 'No se pudo actualizar el servicio.',
  networkError = 'No se pudo conectar con el servidor. Intentá nuevamente.',
): Promise<ApiCallResult<ServicioItem>> {
  return apiMutate<MutarServicioResponse, ServicioItem>(
    `/api/admin/servicios/${servicioId}`,
    {
      method: 'PATCH',
      body: payload,
      extract: (res) => res.servicio,
      fallbackError,
      networkError,
    },
  );
}

export function eliminarServicioApi(
  servicioId: string,
): Promise<ApiCallResult<true>> {
  return apiMutate<MutarServicioResponse, true>(
    `/api/admin/servicios/${servicioId}`,
    {
      method: 'DELETE',
      extract: () => true,
      fallbackError: 'No se pudo eliminar el servicio.',
      networkError: 'Error de conexión al eliminar el servicio.',
    },
  );
}
