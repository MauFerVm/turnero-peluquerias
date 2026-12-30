import { useState } from 'react';
import type { TurnoAgendaAdminItem } from '../../../../shared/schemas/agenda';

export interface AgendaTurnoAccionesProps {
  turno: TurnoAgendaAdminItem;
  ahoraIso: string;
  procesando: boolean;
  onCambiarAusencia: (turno: TurnoAgendaAdminItem, ausente: boolean) => Promise<boolean>;
  onCancelarTurno: (
    turno: TurnoAgendaAdminItem,
    motivo: string | null,
  ) => Promise<boolean>;
}

type ModoConfirmacion = 'ninguno' | 'ausente' | 'cancelar' | 'anular_pasada';

export function AgendaTurnoAcciones({
  turno,
  ahoraIso,
  procesando,
  onCambiarAusencia,
  onCancelarTurno,
}: AgendaTurnoAccionesProps) {
  const [modoConfirmacion, setModoConfirmacion] =
    useState<ModoConfirmacion>('ninguno');
  const [motivoInterno, setMotivoInterno] = useState('');

  const yaInicio =
    Date.parse(turno.fecha_hora_inicio) <= Date.parse(ahoraIso);

  const esReservaWebFuturaConfirmada =
    !turno.es_sin_reserva &&
    turno.estado_persistido === 'confirmado' &&
    !yaInicio;

  const esReservaWebIniciadaOCompletada =
    !turno.es_sin_reserva &&
    turno.estado_persistido === 'confirmado' &&
    yaInicio;

  const esReservaWebAusente =
    !turno.es_sin_reserva && turno.estado_persistido === 'ausente';

  const esPasadaCompletada =
    turno.es_sin_reserva && turno.estado_persistido === 'completado';

  if (
    !esReservaWebFuturaConfirmada &&
    !esReservaWebIniciadaOCompletada &&
    !esReservaWebAusente &&
    !esPasadaCompletada
  ) {
    return null;
  }

  async function handleConfirmarAusencia() {
    const ok = await onCambiarAusencia(turno, true);
    if (ok) {
      setModoConfirmacion('ninguno');
    }
  }

  async function handleRevertirAusencia() {
    await onCambiarAusencia(turno, false);
  }

  async function handleConfirmarCancelacionWeb() {
    const motivoLimpio = motivoInterno.trim();
    const ok = await onCancelarTurno(
      turno,
      motivoLimpio.length > 0 ? motivoLimpio : null,
    );
    if (ok) {
      setModoConfirmacion('ninguno');
      setMotivoInterno('');
    }
  }

  async function handleConfirmarAnularPasada() {
    const ok = await onCancelarTurno(
      turno,
      'Carga de cliente de pasada anulada desde agenda.',
    );
    if (ok) {
      setModoConfirmacion('ninguno');
    }
  }

  if (modoConfirmacion === 'cancelar' && esReservaWebFuturaConfirmada) {
    return (
      <div
        className="w-full space-y-2.5 rounded-xl border p-3 sm:min-w-[20rem]"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--status-warning-border)',
        }}
      >
        <p className="text-xs font-bold">
          ¿Cancelar este turno? Se notificará al cliente por correo.
        </p>
        <div>
          <label
            htmlFor={`motivo-cancelar-${turno.id}`}
            className="sr-only"
          >
            Motivo interno opcional
          </label>
          <input
            id={`motivo-cancelar-${turno.id}`}
            type="text"
            maxLength={200}
            value={motivoInterno}
            onChange={(e) => setMotivoInterno(e.target.value)}
            disabled={procesando}
            placeholder="Motivo interno opcional (no se envía al cliente)"
            className="ui-input py-1.5 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={procesando}
            onClick={() => {
              setModoConfirmacion('ninguno');
              setMotivoInterno('');
            }}
            className="ui-btn-secondary px-3 py-1 text-xs"
          >
            Volver
          </button>
          <button
            type="button"
            disabled={procesando}
            onClick={() => void handleConfirmarCancelacionWeb()}
            className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--status-error-bg)',
              borderColor: 'var(--status-error-border)',
              color: 'var(--status-error-text)',
            }}
          >
            {procesando ? 'Cancelando...' : 'Confirmar cancelación'}
          </button>
        </div>
      </div>
    );
  }

  if (modoConfirmacion === 'ausente' && esReservaWebIniciadaOCompletada) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="text-xs font-semibold"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          ¿Marcar ausencia?
        </span>
        <button
          type="button"
          disabled={procesando}
          onClick={() => setModoConfirmacion('ninguno')}
          className="ui-btn-secondary px-2.5 py-1 text-xs"
        >
          Volver
        </button>
        <button
          type="button"
          disabled={procesando}
          onClick={() => void handleConfirmarAusencia()}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: 'var(--status-error-bg)',
            borderColor: 'var(--status-error-border)',
            color: 'var(--status-error-text)',
          }}
        >
          {procesando ? 'Guardando...' : 'Sí, marcar ausente'}
        </button>
      </div>
    );
  }

  if (modoConfirmacion === 'anular_pasada' && esPasadaCompletada) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="text-xs font-semibold"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          ¿Anular carga?
        </span>
        <button
          type="button"
          disabled={procesando}
          onClick={() => setModoConfirmacion('ninguno')}
          className="ui-btn-secondary px-2.5 py-1 text-xs"
        >
          Volver
        </button>
        <button
          type="button"
          disabled={procesando}
          onClick={() => void handleConfirmarAnularPasada()}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: 'var(--status-warning-bg)',
            borderColor: 'var(--status-warning-border)',
            color: 'var(--status-warning-text)',
          }}
        >
          {procesando ? 'Anulando...' : 'Sí, anular'}
        </button>
      </div>
    );
  }

  if (esReservaWebFuturaConfirmada) {
    return (
      <button
        type="button"
        disabled={procesando}
        onClick={() => setModoConfirmacion('cancelar')}
        className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
        style={{
          backgroundColor: 'var(--status-error-bg)',
          borderColor: 'var(--status-error-border)',
          color: 'var(--status-error-text)',
        }}
      >
        Cancelar
      </button>
    );
  }

  if (esReservaWebIniciadaOCompletada) {
    return (
      <button
        type="button"
        disabled={procesando}
        onClick={() => setModoConfirmacion('ausente')}
        className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
        style={{
          backgroundColor: 'var(--status-warning-bg)',
          borderColor: 'var(--status-warning-border)',
          color: 'var(--status-warning-text)',
        }}
      >
        Marcar ausente
      </button>
    );
  }

  if (esReservaWebAusente) {
    return (
      <button
        type="button"
        disabled={procesando}
        onClick={() => void handleRevertirAusencia()}
        className="ui-btn-secondary px-3 py-1.5 text-xs"
      >
        {procesando ? 'Revirtiendo...' : 'Deshacer ausencia'}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={procesando}
      onClick={() => setModoConfirmacion('anular_pasada')}
      className="ui-btn-secondary px-3 py-1 text-xs"
    >
      Anular
    </button>
  );
}
