import type {
  GuardarHorariosSemanaInput,
  HorariosNegocioAdminData,
} from '../../../../shared/schemas/horarios';
import {
  type ApiCallResult,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

export type { ApiCallResult };

interface HorariosNegocioResponse {
  ok: boolean;
  horarios?: HorariosNegocioAdminData;
  error?: string;
}

export function obtenerHorariosNegocioApi(
  signal?: AbortSignal,
): Promise<HorariosNegocioAdminData> {
  return apiGet<HorariosNegocioResponse, HorariosNegocioAdminData>(
    '/api/admin/horarios/negocio',
    {
      signal,
      extract: (res) => res.horarios,
      fallbackError: 'No se pudieron cargar los horarios del local.',
    },
  );
}

export function guardarHorariosNegocioApi(
  payload: GuardarHorariosSemanaInput,
): Promise<ApiCallResult<HorariosNegocioAdminData>> {
  return apiMutate<HorariosNegocioResponse, HorariosNegocioAdminData>(
    '/api/admin/horarios/negocio',
    {
      method: 'PUT',
      body: payload,
      extract: (res) => res.horarios,
      fallbackError: 'No se pudieron guardar los horarios.',
    },
  );
}
