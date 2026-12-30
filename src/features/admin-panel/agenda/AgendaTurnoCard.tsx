import type { CSSProperties, ReactNode } from 'react';
import type { EstadoTurno } from '../../../../shared/estadoTurno';
import type { TurnoAgendaAdminItem } from '../../../../shared/schemas/agenda';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../../lib/moneda';

export interface AgendaTurnoCardProps {
  turno: TurnoAgendaAdminItem;
  mostrarProfesional: boolean;
  /** Espacio preparado para las acciones rápidas del sub-paso 8.2 (Ausente / Cancelar). */
  accionesSlot?: ReactNode;
}

function obtenerConfigBadgeEstado(
  estadoEfectivo: EstadoTurno,
  estadoPersistido: EstadoTurno,
): { etiqueta: string; style: CSSProperties } {
  switch (estadoEfectivo) {
    case 'confirmado':
      return {
        etiqueta: 'Confirmado',
        style: {
          backgroundColor:
            'color-mix(in srgb, var(--color-brand-accent) 16%, var(--color-brand-surface))',
          borderColor: 'var(--color-brand-accent)',
          color: 'var(--color-brand-text)',
        },
      };
    case 'completado':
      return {
        etiqueta:
          estadoPersistido === 'confirmado'
            ? 'Completado (asumido)'
            : 'Completado',
        style: {
          backgroundColor: 'var(--status-success-bg)',
          borderColor: 'var(--status-success-border)',
          color: 'var(--status-success-text)',
        },
      };
    case 'ausente':
      return {
        etiqueta: 'Ausente',
        style: {
          backgroundColor: 'var(--status-error-bg)',
          borderColor: 'var(--status-error-border)',
          color: 'var(--status-error-text)',
        },
      };
    case 'cancelado_por_cliente':
      return {
        etiqueta: 'Cancelado (cliente)',
        style: {
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
          color: 'var(--color-brand-text-muted)',
        },
      };
    case 'cancelado_por_peluquero':
      return {
        etiqueta: 'Cancelado (local)',
        style: {
          backgroundColor: 'var(--status-warning-bg)',
          borderColor: 'var(--status-warning-border)',
          color: 'var(--status-warning-text)',
        },
      };
  }
}

export function AgendaTurnoCard({
  turno,
  mostrarProfesional,
  accionesSlot,
}: AgendaTurnoCardProps) {
  const badgeEstado = obtenerConfigBadgeEstado(
    turno.estado_efectivo,
    turno.estado_persistido,
  );

  const esCancelado =
    turno.estado_efectivo === 'cancelado_por_cliente' ||
    turno.estado_efectivo === 'cancelado_por_peluquero';

  const tieneAccionesPie = Boolean(turno.whatsapp_url || accionesSlot);

  return (
    <article
      className="ui-card flex flex-col gap-3.5 p-4 shadow-sm transition sm:p-5"
      style={esCancelado ? { opacity: 0.78 } : undefined}
    >
      {/* Cabecera: horario + badges de estado y ausencias previas */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="rounded-xl border px-3 py-1.5 font-mono text-sm font-bold sm:text-base"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text)',
            }}
          >
            {turno.hora_inicio_cordoba} – {turno.hora_fin_cordoba}
          </div>

          <span
            className="text-xs font-semibold"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {formatearDuracionMinutos(turno.duracion_minutos_historica)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {turno.ausencias_previas > 0 && (
            <span
              title="Cantidad de turnos previos en estado ausente asociados a este correo o celular"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--status-warning-bg)',
                borderColor: 'var(--status-warning-border)',
                color: 'var(--status-warning-text)',
              }}
            >
              <span aria-hidden="true">⚠</span>
              <span>
                {turno.ausencias_previas}{' '}
                {turno.ausencias_previas === 1
                  ? 'ausencia previa'
                  : 'ausencias previas'}
              </span>
            </span>
          )}

          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold"
            style={badgeEstado.style}
          >
            {badgeEstado.etiqueta}
          </span>
        </div>
      </div>

      {/* Cuerpo principal: servicio, precio congelado, profesional y cliente */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 sm:justify-start">
            <h3 className="text-sm font-bold sm:text-base">
              {turno.servicio.nombre}
            </h3>
            <span
              className="rounded-lg border px-2 py-0.5 font-mono text-xs font-bold"
              style={{
                backgroundColor: 'var(--color-brand-bg)',
                borderColor: 'var(--color-brand-border)',
              }}
            >
              {formatearMonedaARS(turno.precio_historico)}
            </span>
          </div>

          {mostrarProfesional && (
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Profesional:{' '}
              <strong style={{ color: 'var(--color-brand-text)' }}>
                {turno.peluquero.nombre} {turno.peluquero.apellido}
              </strong>
            </p>
          )}

          {esCancelado && turno.motivo_cancelacion && (
            <p
              className="text-xs italic"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Nota interna: {turno.motivo_cancelacion}
            </p>
          )}
        </div>

        <div className="space-y-0.5 sm:text-right">
          {turno.cliente ? (
            <>
              <p className="text-sm font-bold">
                {turno.cliente.nombre} {turno.cliente.apellido}
              </p>
              <p
                className="break-all text-xs"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {turno.cliente.celular}
                {turno.cliente.correo ? ` · ${turno.cliente.correo}` : ''}
              </p>
            </>
          ) : (
            <span
              className="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--color-brand-bg)',
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text-muted)',
              }}
            >
              Cliente de pasada
            </span>
          )}
        </div>
      </div>

      {/* Pie extensible de acciones (WhatsApp + futuros botones de 8.2) */}
      {tieneAccionesPie && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <div>
            {turno.whatsapp_url && (
              <a
                href={turno.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90"
                style={{
                  backgroundColor: 'var(--status-success-bg)',
                  borderColor: 'var(--status-success-border)',
                  color: 'var(--status-success-text)',
                }}
              >
                <span>WhatsApp</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>

          {accionesSlot && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {accionesSlot}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
