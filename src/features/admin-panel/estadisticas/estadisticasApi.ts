import type { EstadisticasAdminData } from '../../../../shared/schemas/estadisticas';
import { type ApiEnvelopeBase, apiGet } from '../../../lib/apiClient';

interface EstadisticasAdminResponse extends ApiEnvelopeBase {
  estadisticas?: EstadisticasAdminData;
}

export async function fetchEstadisticasAdmin(params: {
  fecha: string;
  mes: string;
  signal?: AbortSignal;
}): Promise<EstadisticasAdminData> {
  const searchParams = new URLSearchParams({
    fecha: params.fecha,
    mes: params.mes,
  });

  return apiGet<EstadisticasAdminResponse, EstadisticasAdminData>(
    `/api/admin/estadisticas?${searchParams.toString()}`,
    {
      signal: params.signal,
      extract: (res) => res.estadisticas,
      fallbackError: 'No se pudieron cargar las estadísticas y caja.',
    },
  );
}
