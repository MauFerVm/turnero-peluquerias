import type {
  CancelacionTurnoAutogestionData,
  CodigoErrorAutogestion,
  ReprogramacionTurnoAutogestionData,
  ReprogramarTurnoPublicoInput,
  TurnoAutogestionData,
} from '../../../shared/schemas/turnosAutogestion';
import {
  type ApiCallResult,
  type ApiEnvelopeBase,
  apiMutate,
} from '../../lib/apiClient';

export interface AutogestionApiErrorEnvelope extends ApiEnvelopeBase {
  codigo?: CodigoErrorAutogestion | string;
  suspendido?: boolean;
}

type ConsultaTurnoEnvelope = AutogestionApiErrorEnvelope &
  Partial<TurnoAutogestionData>;

interface CancelarTurnoEnvelope extends AutogestionApiErrorEnvelope {
  estado?: 'cancelado_por_cliente';
  cancelado_el?: string;
  mensaje?: string;
}

interface ReprogramarTurnoEnvelope extends AutogestionApiErrorEnvelope {
  turno?: ReprogramacionTurnoAutogestionData['turno'];
  token_autogestion?: string;
  ruta_autogestion?: string;
  correo_enviado?: boolean;
}

export type ResultadoConsultaAutogestion =
  | { tipo: 'ok'; data: TurnoAutogestionData }
  | { tipo: 'token_expirado'; status: number; mensaje: string }
  | { tipo: 'sitio_suspendido'; mensaje: string }
  | { tipo: 'error'; mensaje: string };

export async function consultarTurnoPorTokenApi(
  token: string,
  signal?: AbortSignal,
): Promise<ResultadoConsultaAutogestion> {
  try {
    const response = await fetch(
      `/api/public/turnos/${encodeURIComponent(token)}`,
      {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        signal,
      },
    );

    const payload = (await response
      .json()
      .catch(() => null)) as ConsultaTurnoEnvelope | null;

    if (response.status === 503 || payload?.codigo === 'SITIO_SUSPENDIDO') {
      return {
        tipo: 'sitio_suspendido',
        mensaje: payload?.error ?? 'Sitio temporalmente suspendido',
      };
    }

    if (
      response.status === 404 ||
      response.status === 410 ||
      payload?.codigo === 'TOKEN_INVALIDO_O_EXPIRADO'
    ) {
      return {
        tipo: 'token_expirado',
        status: response.status,
        mensaje:
          payload?.error ??
          'Este enlace ya no se encuentra vigente o no es válido.',
      };
    }

    if (!response.ok || !payload?.ok || !payload.turno || !payload.negocio) {
      return {
        tipo: 'error',
        mensaje:
          payload?.error ??
          'No pudimos cargar los datos de tu turno en este momento.',
      };
    }

    return {
      tipo: 'ok',
      data: {
        turno: payload.turno,
        negocio: payload.negocio,
        negocio_pausado: Boolean(payload.negocio_pausado),
        margen_cancelacion_horas: Number(payload.margen_cancelacion_horas ?? 0),
        max_reprogramaciones: Number(payload.max_reprogramaciones ?? 0),
        reprogramaciones_restantes: Number(
          payload.reprogramaciones_restantes ?? 0,
        ),
        puede_cancelar: Boolean(payload.puede_cancelar),
        puede_reprogramar: Boolean(payload.puede_reprogramar),
        motivo_restriccion_cancelacion:
          payload.motivo_restriccion_cancelacion ?? null,
        motivo_restriccion_reprogramacion:
          payload.motivo_restriccion_reprogramacion ?? null,
      },
    };
  } catch (err) {
    if (signal?.aborted) {
      return { tipo: 'error', mensaje: '' };
    }
    return {
      tipo: 'error',
      mensaje:
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo conectar con el servidor. Revisá tu conexión e intentá nuevamente.',
    };
  }
}

export async function cancelarTurnoPorTokenApi(
  token: string,
): Promise<
  ApiCallResult<CancelacionTurnoAutogestionData, CancelarTurnoEnvelope>
> {
  return apiMutate<CancelarTurnoEnvelope, CancelacionTurnoAutogestionData>(
    `/api/public/turnos/${encodeURIComponent(token)}/cancelar`,
    {
      method: 'POST',
      extract: (res) =>
        res.estado === 'cancelado_por_cliente'
          ? {
              estado: res.estado,
              cancelado_el: res.cancelado_el ?? new Date().toISOString(),
              mensaje: res.mensaje ?? 'Tu turno fue cancelado correctamente.',
            }
          : undefined,
      fallbackError: 'No se pudo cancelar el turno. Intentá nuevamente.',
    },
  );
}

export async function reprogramarTurnoPorTokenApi(
  token: string,
  payload: ReprogramarTurnoPublicoInput,
): Promise<
  ApiCallResult<ReprogramacionTurnoAutogestionData, ReprogramarTurnoEnvelope>
> {
  return apiMutate<
    ReprogramarTurnoEnvelope,
    ReprogramacionTurnoAutogestionData
  >(`/api/public/turnos/${encodeURIComponent(token)}/reprogramar`, {
    method: 'POST',
    body: payload,
    extract: (res) =>
      res.turno && res.token_autogestion && res.ruta_autogestion
        ? {
            turno: res.turno,
            token_autogestion: res.token_autogestion,
            ruta_autogestion: res.ruta_autogestion,
            correo_enviado: Boolean(res.correo_enviado),
          }
        : undefined,
    fallbackError: 'No se pudo reprogramar el turno. Intentá nuevamente.',
  });
}
