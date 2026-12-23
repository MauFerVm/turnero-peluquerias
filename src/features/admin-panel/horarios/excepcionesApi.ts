import type {
  ConflictoTurnosComprometidosResponse,
  CrearExcepcionAgendaInput,
  CrearExcepcionResultadoData,
  ExcepcionesAdminListData,
  TurnoComprometidoItem,
} from '../../../../shared/schemas/excepciones';
import {
  type ApiCallResult,
  type ApiEnvelopeBase,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

interface ListarExcepcionesResponse
  extends ApiEnvelopeBase,
    Partial<ExcepcionesAdminListData> {}

interface CrearExcepcionSuccessResponse
  extends ApiEnvelopeBase,
    Partial<CrearExcepcionResultadoData> {
  codigo?: string;
  requiere_confirmacion?: boolean;
  turnos_comprometidos?: TurnoComprometidoItem[];
  cantidad_turnos_comprometidos?: number;
}

interface EliminarExcepcionResponse extends ApiEnvelopeBase {
  mensaje?: string;
}

export type CrearExcepcionApiResult =
  | {
      ok: true;
      data: CrearExcepcionResultadoData;
    }
  | {
      ok: false;
      conflictoTurnos: true;
      mensaje: string;
      turnosComprometidos: TurnoComprometidoItem[];
    }
  | {
      ok: false;
      conflictoTurnos: false;
      error: string;
    };

export function obtenerExcepcionesAdminApi(
  options?: {
    peluqueroId?: string;
    incluirPasadas?: boolean;
    signal?: AbortSignal;
  },
): Promise<ExcepcionesAdminListData> {
  const search = new URLSearchParams();
  if (options?.peluqueroId) {
    search.set('peluquero_id', options.peluqueroId);
  }
  if (options?.incluirPasadas) {
    search.set('incluir_pasadas', 'true');
  }
  const qs = search.toString();
  const url = qs
    ? `/api/admin/horarios/excepciones?${qs}`
    : '/api/admin/horarios/excepciones';

  return apiGet<ListarExcepcionesResponse, ExcepcionesAdminListData>(url, {
    signal: options?.signal,
    extract: (res) =>
      res.excepciones && res.peluqueros_activos && res.hoy_cordoba
        ? {
            excepciones: res.excepciones,
            peluqueros_activos: res.peluqueros_activos,
            hoy_cordoba: res.hoy_cordoba,
          }
        : undefined,
    fallbackError: 'No se pudieron cargar las excepciones de agenda.',
  });
}

export async function crearExcepcionAdminApi(
  payload: CrearExcepcionAgendaInput,
): Promise<CrearExcepcionApiResult> {
  const res = await apiMutate<
    CrearExcepcionSuccessResponse,
    CrearExcepcionResultadoData
  >('/api/admin/horarios/excepciones', {
    method: 'POST',
    body: payload,
    extract: (raw) =>
      raw.excepcion
        ? {
            excepcion: raw.excepcion,
            turnos_cancelados_count: raw.turnos_cancelados_count ?? 0,
            turnos_cancelados: raw.turnos_cancelados ?? [],
          }
        : undefined,
    fallbackError: 'No se pudo registrar la excepción de agenda.',
  });

  if (res.ok) {
    return { ok: true, data: res.data };
  }

  const rawConflicto = res.raw as
    | Partial<ConflictoTurnosComprometidosResponse>
    | undefined;

  if (
    res.status === 409 &&
    rawConflicto?.codigo === 'TURNOS_COMPROMETIDOS' &&
    Array.isArray(rawConflicto.turnos_comprometidos)
  ) {
    return {
      ok: false,
      conflictoTurnos: true,
      mensaje: res.error,
      turnosComprometidos: rawConflicto.turnos_comprometidos,
    };
  }

  return {
    ok: false,
    conflictoTurnos: false,
    error: res.error,
  };
}

export function eliminarExcepcionAdminApi(
  excepcionId: string,
): Promise<ApiCallResult<string>> {
  return apiMutate<EliminarExcepcionResponse, string>(
    `/api/admin/horarios/excepciones/${encodeURIComponent(excepcionId)}`,
    {
      method: 'DELETE',
      extract: (res) => res.mensaje ?? 'Excepción levantada correctamente.',
      fallbackError: 'No se pudo levantar la excepción seleccionada.',
    },
  );
}

/** Formatea `YYYY-MM-DD` como `DD/MM/YYYY`. */
export function formatearFechaAr(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-');
  if (!anio || !mes || !dia) {
    return fechaIso;
  }
  return `${dia}/${mes}/${anio}`;
}

export function describirRangoFechasAr(
  fechaInicio: string,
  fechaFin: string,
): string {
  if (fechaInicio === fechaFin) {
    return formatearFechaAr(fechaInicio);
  }
  return `${formatearFechaAr(fechaInicio)} al ${formatearFechaAr(fechaFin)}`;
}
