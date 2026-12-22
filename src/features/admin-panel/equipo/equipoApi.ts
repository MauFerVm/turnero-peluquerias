import type {
  ActualizarMiembroEquipoInput,
  AsignarServiciosMiembroInput,
  CrearPeluqueroInput,
  MiembroEquipoItem,
} from '../../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../../shared/schemas/servicios';
import {
  type ApiCallResult,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

export type { ApiCallResult };

interface ObtenerEquipoResponse {
  ok: boolean;
  miembros?: MiembroEquipoItem[];
  servicios_catalogo?: ServicioItem[];
  error?: string;
}

interface MutarMiembroResponse {
  ok: boolean;
  miembro?: MiembroEquipoItem;
  mensaje?: string;
  error?: string;
}

export function obtenerEquipoYCatalogoApi(signal?: AbortSignal): Promise<{
  miembros: MiembroEquipoItem[];
  servicios_catalogo: ServicioItem[];
}> {
  return apiGet<
    ObtenerEquipoResponse,
    { miembros: MiembroEquipoItem[]; servicios_catalogo: ServicioItem[] }
  >('/api/admin/equipo', {
    signal,
    extract: (res) =>
      res.miembros && res.servicios_catalogo
        ? { miembros: res.miembros, servicios_catalogo: res.servicios_catalogo }
        : undefined,
  });
}

export function crearPeluqueroApi(
  payload: CrearPeluqueroInput,
): Promise<ApiCallResult<MiembroEquipoItem>> {
  return apiMutate<MutarMiembroResponse, MiembroEquipoItem>(
    '/api/admin/equipo',
    {
      method: 'POST',
      body: payload,
      extract: (res) => res.miembro,
      fallbackError: 'No se pudo dar de alta al peluquero.',
    },
  );
}

export function actualizarMiembroEquipoApi(
  miembroId: string,
  payload: ActualizarMiembroEquipoInput,
  fallbackError = 'No se pudieron actualizar los datos.',
  networkError = 'No se pudo conectar con el servidor. Intentá nuevamente.',
): Promise<ApiCallResult<MiembroEquipoItem>> {
  return apiMutate<MutarMiembroResponse, MiembroEquipoItem>(
    `/api/admin/equipo/${miembroId}`,
    {
      method: 'PATCH',
      body: payload,
      extract: (res) => res.miembro,
      fallbackError,
      networkError,
    },
  );
}

export function guardarEspecialidadesMiembroApi(
  miembroId: string,
  payload: AsignarServiciosMiembroInput,
): Promise<ApiCallResult<MiembroEquipoItem>> {
  return apiMutate<MutarMiembroResponse, MiembroEquipoItem>(
    `/api/admin/equipo/${miembroId}/servicios`,
    {
      method: 'PUT',
      body: payload,
      extract: (res) => res.miembro,
      fallbackError: 'No se pudieron guardar los servicios asignados.',
      networkError: 'Error de conexión al guardar las especialidades.',
    },
  );
}

export function eliminarMiembroEquipoApi(
  miembroId: string,
): Promise<ApiCallResult<true>> {
  return apiMutate<MutarMiembroResponse, true>(
    `/api/admin/equipo/${miembroId}`,
    {
      method: 'DELETE',
      extract: () => true,
      fallbackError: 'No se pudo eliminar al integrante.',
      networkError: 'Error de conexión al eliminar al integrante.',
    },
  );
}
