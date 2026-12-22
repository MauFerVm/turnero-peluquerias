import type {
  ActualizarNegocioInput,
  NegocioConfigAdminItem,
} from '../../../../shared/schemas/negocio';
import {
  type ApiCallResult,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

export type { ApiCallResult };

interface NegocioAdminResponse {
  ok: boolean;
  negocio?: NegocioConfigAdminItem;
  error?: string;
}

export function obtenerNegocioAdminApi(
  signal?: AbortSignal,
): Promise<NegocioConfigAdminItem> {
  return apiGet<NegocioAdminResponse, NegocioConfigAdminItem>(
    '/api/admin/negocio',
    {
      signal,
      extract: (res) => res.negocio,
    },
  );
}

export function actualizarNegocioAdminApi(
  payload: ActualizarNegocioInput,
): Promise<ApiCallResult<NegocioConfigAdminItem>> {
  return apiMutate<NegocioAdminResponse, NegocioConfigAdminItem>(
    '/api/admin/negocio',
    {
      method: 'PATCH',
      body: payload,
      extract: (res) => res.negocio,
      fallbackError: 'No se pudieron guardar los datos del local.',
    },
  );
}
