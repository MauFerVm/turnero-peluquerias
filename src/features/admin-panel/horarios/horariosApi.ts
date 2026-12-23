import type {
  GuardarHorariosSemanaInput,
  HorariosNegocioAdminData,
  HorariosPeluqueroAdminData,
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

interface HorariosPeluqueroResponse {
  ok: boolean;
  horarios?: HorariosPeluqueroAdminData;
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

export function obtenerHorariosPeluqueroApi(
  peluqueroId: string,
  signal?: AbortSignal,
): Promise<HorariosPeluqueroAdminData> {
  return apiGet<HorariosPeluqueroResponse, HorariosPeluqueroAdminData>(
    `/api/admin/horarios/peluqueros/${encodeURIComponent(peluqueroId)}`,
    {
      signal,
      extract: (res) => res.horarios,
      fallbackError: 'No se pudieron cargar los horarios del profesional.',
    },
  );
}

export function guardarHorariosPeluqueroApi(
  peluqueroId: string,
  payload: GuardarHorariosSemanaInput,
): Promise<ApiCallResult<HorariosPeluqueroAdminData>> {
  return apiMutate<HorariosPeluqueroResponse, HorariosPeluqueroAdminData>(
    `/api/admin/horarios/peluqueros/${encodeURIComponent(peluqueroId)}`,
    {
      method: 'PUT',
      body: payload,
      extract: (res) => res.horarios,
      fallbackError: 'No se pudieron guardar los horarios del profesional.',
    },
  );
}
