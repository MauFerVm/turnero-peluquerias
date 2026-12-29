import type {
  AgendaAdminData,
  VistaAgenda,
} from '../../../../shared/schemas/agenda';
import { type ApiEnvelopeBase, apiGet } from '../../../lib/apiClient';

interface AgendaAdminResponse extends ApiEnvelopeBase {
  agenda?: AgendaAdminData;
}

export async function fetchAgendaAdmin(params: {
  vista: VistaAgenda;
  fecha: string;
  peluqueroId?: string | null;
  signal?: AbortSignal;
}): Promise<AgendaAdminData> {
  const searchParams = new URLSearchParams({
    vista: params.vista,
    fecha: params.fecha,
  });

  if (params.peluqueroId) {
    searchParams.set('peluquero_id', params.peluqueroId);
  }

  return apiGet<AgendaAdminResponse, AgendaAdminData>(
    `/api/admin/agenda?${searchParams.toString()}`,
    {
      signal: params.signal,
      extract: (res) => res.agenda,
      fallbackError: 'No se pudo cargar la agenda de turnos.',
    },
  );
}
