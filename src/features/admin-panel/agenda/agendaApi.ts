import type { EstadoTurno } from '../../../../shared/estadoTurno';
import type {
  AdvertenciaPasadaItem,
  AgendaAdminData,
  CrearClientePasadaInput,
  TurnoAgendaAdminItem,
  VistaAgenda,
} from '../../../../shared/schemas/agenda';
import {
  type ApiCallResult,
  type ApiEnvelopeBase,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

interface AgendaAdminResponse extends ApiEnvelopeBase {
  agenda?: AgendaAdminData;
}

interface ActualizarAusenciaResponse extends ApiEnvelopeBase {
  turno_id?: string;
  estado_persistido?: EstadoTurno;
  estado_efectivo?: EstadoTurno;
}

interface CancelarTurnoAgendaResponse extends ApiEnvelopeBase {
  turno_id?: string;
  estado_persistido?: 'cancelado_por_peluquero';
  correo_enviado?: boolean;
}

export interface CrearClientePasadaResponse extends ApiEnvelopeBase {
  turno?: TurnoAgendaAdminItem;
  codigo?: 'SOLAPAMIENTO_TURNO_PROXIMO' | 'ADVERTENCIA_CLIENTE_PASADA';
  requiere_confirmacion?: boolean;
  advertencias?: AdvertenciaPasadaItem[];
  proximo_turno_hora?: string;
  minutos_excedidos?: number;
  pasada_en_curso_hasta_hora?: string;
  fuera_de_horario?: boolean;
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

export async function cambiarAusenciaTurnoApi(
  turnoId: string,
  ausente: boolean,
): Promise<
  ApiCallResult<{
    turno_id: string;
    estado_persistido: EstadoTurno;
    estado_efectivo: EstadoTurno;
  }>
> {
  return apiMutate<
    ActualizarAusenciaResponse,
    {
      turno_id: string;
      estado_persistido: EstadoTurno;
      estado_efectivo: EstadoTurno;
    }
  >(`/api/admin/agenda/turnos/${encodeURIComponent(turnoId)}/ausente`, {
    method: 'POST',
    body: { ausente },
    extract: (res) =>
      res.turno_id && res.estado_persistido && res.estado_efectivo
        ? {
            turno_id: res.turno_id,
            estado_persistido: res.estado_persistido,
            estado_efectivo: res.estado_efectivo,
          }
        : undefined,
    fallbackError: ausente
      ? 'No se pudo marcar el turno como ausente.'
      : 'No se pudo revertir la ausencia del turno.',
  });
}

export async function cancelarTurnoAgendaApi(
  turnoId: string,
  motivo: string | null,
): Promise<
  ApiCallResult<{
    turno_id: string;
    correo_enviado: boolean;
  }>
> {
  return apiMutate<
    CancelarTurnoAgendaResponse,
    { turno_id: string; correo_enviado: boolean }
  >(`/api/admin/agenda/turnos/${encodeURIComponent(turnoId)}/cancelar`, {
    method: 'POST',
    body: { motivo },
    extract: (res) =>
      res.turno_id
        ? {
            turno_id: res.turno_id,
            correo_enviado: Boolean(res.correo_enviado),
          }
        : undefined,
    fallbackError: 'No se pudo cancelar el turno seleccionado.',
  });
}

export async function crearClientePasadaApi(
  payload: CrearClientePasadaInput,
): Promise<ApiCallResult<TurnoAgendaAdminItem, CrearClientePasadaResponse>> {
  return apiMutate<CrearClientePasadaResponse, TurnoAgendaAdminItem>(
    '/api/admin/agenda/pasada',
    {
      method: 'POST',
      body: payload,
      extract: (res) => res.turno,
      fallbackError: 'No se pudo registrar el cliente de pasada.',
    },
  );
}
