import { useState } from 'react';
import type { TurnoAutogestionData } from '../../../shared/schemas/turnosAutogestion';
import {
  formatearFechaCortaArgentina,
  formatearFechaHumanaArgentina,
} from '../../lib/fechasCordoba';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import { esUrlHttpSegura } from '../public-booking/PublicInfoCards';
import {
  construirUrlWhatsappAutogestion,
  describirMotivoRestriccion,
} from './AutogestionEstadosEspeciales';

export interface TurnoDetalleCardProps {
  datos: TurnoAutogestionData;
  panelReprogramacionAbierto: boolean;
  cancelando: boolean;
  onAlternarReprogramacion: () => void;
  onConfirmarCancelacion: () => Promise<void>;
}

export function TurnoDetalleCard({
  datos,
  panelReprogramacionAbierto,
  cancelando,
  onAlternarReprogramacion,
  onConfirmarCancelacion,
}: TurnoDetalleCardProps) {
  const [confirmandoCancelacion, setConfirmandoCancelacion] = useState(false);

  const {
    turno,
    negocio,
    negocio_pausado: negocioPausado,
    margen_cancelacion_horas: margenHoras,
    max_reprogramaciones: maxReprogramaciones,
    reprogramaciones_restantes: reprogramacionesRestantes,
    puede_cancelar: puedeCancelar,
    puede_reprogramar: puedeReprogramar,
    motivo_restriccion_cancelacion: motivoCancelacion,
    motivo_restriccion_reprogramacion: motivoReprogramacion,
  } = datos;

  const mapsUrl = esUrlHttpSegura(negocio.url_google_maps);
  const direccionTexto = negocio.direccion?.trim() || null;

  const whatsappUrl = construirUrlWhatsappAutogestion(
    negocio.whatsapp,
    `Hola! Te escribo por mi turno de ${turno.servicio.nombre} del ${formatearFechaCortaArgentina(turno.fecha)} a las ${turno.hora_inicio} hs en ${negocio.nombre_comercial}.`,
  );

  const motivoBloqueoVisible = !puedeCancelar
    ? motivoCancelacion
    : !negocioPausado && !puedeReprogramar
      ? motivoReprogramacion
      : null;

  return (
    <section className="ui-card space-y-5 p-5 shadow-sm sm:p-6">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Detalle de tu cita
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Estado: <strong>Confirmado</strong>
          </p>
        </div>

        <span
          className="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text-muted)',
          }}
        >
          Reprogramaciones disponibles: {reprogramacionesRestantes} de{' '}
          {maxReprogramaciones}
        </span>
      </div>

      {/* Grilla de datos del turno */}
      <div
        className="grid grid-cols-1 gap-4 rounded-2xl border p-4 sm:grid-cols-2 sm:p-5"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div>
          <span className="ui-label">Servicio</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {turno.servicio.nombre}
          </p>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Duración:{' '}
            {formatearDuracionMinutos(turno.duracion_minutos_historica)}
          </p>
        </div>

        <div>
          <span className="ui-label">Precio congelado</span>
          <p className="mt-0.5 font-mono text-base font-bold sm:text-lg">
            {formatearMonedaARS(turno.precio_historico)}
          </p>
        </div>

        <div>
          <span className="ui-label">Fecha y horario</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {formatearFechaHumanaArgentina(turno.fecha)}
          </p>
          <p
            className="font-mono text-xs font-semibold sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {turno.hora_inicio} a {turno.hora_fin} hs (Hora Argentina)
          </p>
        </div>

        <div>
          <span className="ui-label">Profesional asignado</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {turno.peluquero.nombre} {turno.peluquero.apellido}
          </p>
        </div>

        {turno.cliente && (
          <div>
            <span className="ui-label">Reservado para</span>
            <p className="mt-0.5 text-sm font-semibold">
              {turno.cliente.nombre} {turno.cliente.apellido}
            </p>
          </div>
        )}

        {(direccionTexto || mapsUrl) && (
          <div>
            <span className="ui-label">Dirección del local</span>
            {direccionTexto && (
              <p className="mt-0.5 text-sm font-semibold">{direccionTexto}</p>
            )}
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-semibold underline underline-offset-2"
                style={{ color: 'var(--color-brand-accent)' }}
              >
                Ver ubicación en Google Maps ↗
              </a>
            )}
          </div>
        )}
      </div>

      {/* Aviso de negocio pausado (mantiene activa la cancelación si está en margen) */}
      {negocioPausado && (
        <div role="status" className="ui-alert-warning space-y-2">
          <p className="font-semibold">
            Reprogramación online temporalmente pausada
          </p>
          <p className="text-xs leading-relaxed sm:text-sm">
            En este momento no es posible reprogramar turnos por la web, pero tu
            cita sigue registrada y podés cancelarla desde esta pantalla si no
            vas a asistir.
          </p>
        </div>
      )}

      {/* Aviso de restricción por margen vencido o tope de reprogramaciones + botón WhatsApp */}
      {motivoBloqueoVisible && (
        <div role="status" className="ui-alert-warning space-y-3">
          <p className="text-xs leading-relaxed sm:text-sm">
            <strong>Atención:</strong>{' '}
            {describirMotivoRestriccion(motivoBloqueoVisible, margenHoras)}{' '}
            Comunicate directamente con el local si necesitás asistencia.
          </p>
          {whatsappUrl && (
            <div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-90"
                style={{
                  backgroundColor: 'var(--status-success-bg)',
                  borderColor: 'var(--status-success-border)',
                  color: 'var(--status-success-text)',
                }}
              >
                Escribir por WhatsApp al local ↗
              </a>
            </div>
          )}
        </div>
      )}

      {/* Regla informativa de margen de cancelación */}
      <p
        className="border-t pt-3 text-xs leading-relaxed"
        style={{
          borderColor: 'var(--color-brand-border)',
          color: 'var(--color-brand-text-muted)',
        }}
      >
        {margenHoras > 0 ? (
          <>
            Política de cambios: las cancelaciones y reprogramaciones online
            están habilitadas hasta <strong>{margenHoras} h</strong> antes del
            inicio del turno.
          </>
        ) : (
          <>
            Podés gestionar tu reserva online hasta el horario de inicio de la
            cita.
          </>
        )}
      </p>

      {/* Confirmación inline en 2 pasos para cancelar */}
      {confirmandoCancelacion && puedeCancelar ? (
        <div
          role="alert"
          className="ui-alert-error space-y-3 p-4"
        >
          <div>
            <p className="text-sm font-bold">
              ¿Seguro que querés cancelar tu turno?
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              Esta acción liberará tu horario inmediatamente y este enlace de
              autogestión dejará de estar activo.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={cancelando}
              onClick={() => setConfirmandoCancelacion(false)}
              className="ui-btn-secondary py-2 text-xs"
            >
              Volver
            </button>
            <button
              type="button"
              disabled={cancelando}
              onClick={() => void onConfirmarCancelacion()}
              className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                backgroundColor: 'var(--status-error-text)',
                borderColor: 'var(--status-error-text)',
                color: 'var(--color-brand-surface)',
              }}
            >
              {cancelando ? 'Cancelando turno...' : 'Sí, cancelar turno'}
            </button>
          </div>
        </div>
      ) : (
        (puedeCancelar || (puedeReprogramar && !negocioPausado)) && (
          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
            {puedeCancelar && (
              <button
                type="button"
                disabled={cancelando}
                onClick={() => setConfirmandoCancelacion(true)}
                className="ui-btn-secondary w-full sm:w-auto"
              >
                Cancelar turno
              </button>
            )}

            {puedeReprogramar && !negocioPausado && (
              <button
                type="button"
                disabled={cancelando}
                onClick={onAlternarReprogramacion}
                className="ui-btn-primary w-full sm:w-auto"
              >
                {panelReprogramacionAbierto
                  ? 'Ocultar reprogramación'
                  : 'Reprogramar turno'}
              </button>
            )}
          </div>
        )
      )}
    </section>
  );
}
