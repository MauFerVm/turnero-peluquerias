import type { DisponibilidadPublicaData } from '../../../shared/schemas/disponibilidad';
import type {
  CrearTurnoPublicoInput,
  TurnoPublicoConfirmadoItem,
} from '../../../shared/schemas/turnosPublicos';
import {
  type ApiCallResult,
  type ApiEnvelopeBase,
  apiGet,
  apiMutate,
} from '../../lib/apiClient';

interface DisponibilidadPublicaResponse extends ApiEnvelopeBase {
  disponibilidad?: DisponibilidadPublicaData;
}

export interface CrearTurnoPublicoResponse extends ApiEnvelopeBase {
  turno?: TurnoPublicoConfirmadoItem;
  codigo?: string;
  suspendido?: boolean;
}

export type PreferenciaProfesional = 'cualquiera' | string;

export async function fetchDisponibilidadPublica(params: {
  fecha: string;
  servicioId: string;
  peluqueroId?: PreferenciaProfesional | null;
  excluirToken?: string | null;
  signal?: AbortSignal;
}): Promise<DisponibilidadPublicaData> {
  const searchParams = new URLSearchParams({
    fecha: params.fecha,
    servicio_id: params.servicioId,
  });

  if (params.peluqueroId && params.peluqueroId !== 'cualquiera') {
    searchParams.set('peluquero_id', params.peluqueroId);
  }
  if (params.excluirToken) {
    searchParams.set('excluir_token', params.excluirToken);
  }

  return apiGet<DisponibilidadPublicaResponse, DisponibilidadPublicaData>(
    `/api/public/disponibilidad?${searchParams.toString()}`,
    {
      signal: params.signal,
      extract: (res) => res.disponibilidad,
      fallbackError: 'No se pudo consultar la disponibilidad de horarios.',
    },
  );
}

export async function crearTurnoPublicoApi(
  payload: CrearTurnoPublicoInput & { turnstileToken: string },
): Promise<ApiCallResult<TurnoPublicoConfirmadoItem, CrearTurnoPublicoResponse>> {
  return apiMutate<CrearTurnoPublicoResponse, TurnoPublicoConfirmadoItem>(
    '/api/public/turnos',
    {
      method: 'POST',
      body: payload,
      extract: (res) => res.turno,
      fallbackError: 'No se pudo confirmar la reserva. Intentá nuevamente.',
      networkError:
        'No se pudo conectar con el servidor para confirmar tu turno. Revisá tu conexión e intentá nuevamente.',
    },
  );
}
