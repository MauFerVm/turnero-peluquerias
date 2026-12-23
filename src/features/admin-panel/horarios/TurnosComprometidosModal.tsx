import { useEffect } from 'react';
import type {
  CrearExcepcionAgendaInput,
  TurnoComprometidoItem,
} from '../../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import { describirRangoFechasAr, formatearFechaAr } from './excepcionesApi';

export interface TurnosComprometidosModalProps {
  solicitudPendiente: CrearExcepcionAgendaInput;
  turnos: readonly TurnoComprometidoItem[];
  mensajeConflicto: string;
  peluquerosActivos: readonly PeluqueroActivoResumen[];
  confirmando: boolean;
  onCancelarModal: () => void;
  onConfirmarBloqueo: () => void;
}

export function TurnosComprometidosModal({
  solicitudPendiente,
  turnos,
  mensajeConflicto,
  peluquerosActivos,
  confirmando,
  onCancelarModal,
  onConfirmarBloqueo,
}: TurnosComprometidosModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !confirmando) {
        event.preventDefault();
        onCancelarModal();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [confirmando, onCancelarModal]);

  const profesionalObjetivo = solicitudPendiente.peluquero_id
    ? peluquerosActivos.find((p) => p.id === solicitudPendiente.peluquero_id)
    : null;

  const textoAlcance = solicitudPendiente.peluquero_id
    ? profesionalObjetivo
      ? `${profesionalObjetivo.nombre} ${profesionalObjetivo.apellido}`.trim()
      : 'Profesional seleccionado'
    : 'Todo el local (cierre general)';

  const textoFechas = describirRangoFechasAr(
    solicitudPendiente.fecha_inicio,
    solicitudPendiente.fecha_fin,
  );

  const textoHorario =
    solicitudPendiente.hora_inicio && solicitudPendiente.hora_fin
      ? `${solicitudPendiente.hora_inicio} a ${solicitudPendiente.hora_fin} hs`
      : 'Día completo';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-turnos-comprometidos-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor:
          'color-mix(in srgb, var(--color-brand-text) 52%, transparent)',
      }}
    >
      <div className="ui-card flex max-h-[90vh] w-full max-w-2xl flex-col p-5 shadow-xl sm:p-6">
        <div className="ui-alert-warning">
          <h3
            id="modal-turnos-comprometidos-titulo"
            className="text-sm font-bold sm:text-base"
          >
            Turnos confirmados afectados ({turnos.length})
          </h3>
          <p className="mt-1 text-xs leading-relaxed sm:text-sm">
            {mensajeConflicto}
          </p>
        </div>

        <div
          className="mt-3.5 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p className="font-semibold">
            Bloqueo a registrar: {textoAlcance} · {textoFechas} ({textoHorario})
          </p>
          {solicitudPendiente.motivo && (
            <p
              className="mt-0.5"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Motivo: {solicitudPendiente.motivo}
            </p>
          )}
        </div>

        <p
          className="mt-3 text-xs font-medium"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Podés avisar a cada cliente por WhatsApp antes de confirmar la
          cancelación:
        </p>

        <div className="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {turnos.map((turno) => {
            const nombreCliente = turno.cliente
              ? `${turno.cliente.nombre} ${turno.cliente.apellido}`.trim()
              : 'Cliente sin reserva';

            return (
              <article
                key={turno.id}
                className="flex flex-col gap-2.5 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  backgroundColor: 'var(--color-brand-bg)',
                  borderColor: 'var(--color-brand-border)',
                }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold">{nombreCliente}</p>
                    <span
                      className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--color-brand-surface)',
                        borderColor: 'var(--color-brand-border)',
                      }}
                    >
                      {formatearFechaAr(turno.fecha_cordoba)} ·{' '}
                      {turno.hora_inicio_cordoba}–{turno.hora_fin_cordoba}
                    </span>
                  </div>

                  <p
                    className="text-xs"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    {turno.servicio.nombre} · Atiende {turno.peluquero.nombre}{' '}
                    {turno.peluquero.apellido}
                  </p>

                  {turno.cliente && (
                    <p
                      className="text-[11px]"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      Tel: {turno.cliente.celular} · {turno.cliente.correo}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {turno.whatsapp_url ? (
                    <a
                      href={turno.whatsapp_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--status-success-bg)',
                        borderColor: 'var(--status-success-border)',
                        color: 'var(--status-success-text)',
                      }}
                    >
                      Avisar por WhatsApp ↗
                    </a>
                  ) : (
                    <span
                      className="inline-flex items-center rounded-xl border px-3 py-1.5 text-xs font-medium opacity-70"
                      style={{
                        borderColor: 'var(--color-brand-border)',
                        color: 'var(--color-brand-text-muted)',
                      }}
                    >
                      Sin WhatsApp
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div
          className="mt-4 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <button
            type="button"
            disabled={confirmando}
            onClick={onCancelarModal}
            className="ui-btn-secondary"
          >
            Volver sin bloquear
          </button>
          <button
            type="button"
            disabled={confirmando}
            onClick={onConfirmarBloqueo}
            className="ui-btn-primary"
          >
            {confirmando
              ? 'Cancelando turnos y bloqueando...'
              : 'Confirmar cancelación y bloquear'}
          </button>
        </div>
      </div>
    </div>
  );
}
