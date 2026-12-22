import type { ServicioItem } from '../../../../shared/schemas/servicios';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../../lib/moneda';

export interface ServicioItemCardProps {
  servicio: ServicioItem;
  procesando: boolean;
  pidiendoConfirmacion: boolean;
  onAbrirEditar: (servicio: ServicioItem) => void;
  onAlternarActivo: (servicio: ServicioItem) => void;
  onCambiarConfirmacionEliminar: (servicioId: string | null) => void;
  onConfirmarEliminar: (servicio: ServicioItem) => void;
}

export function ServicioItemCard({
  servicio,
  procesando,
  pidiendoConfirmacion,
  onAbrirEditar,
  onAlternarActivo,
  onCambiarConfirmacionEliminar,
  onConfirmarEliminar,
}: ServicioItemCardProps) {
  return (
    <article
      className="rounded-2xl border p-4 shadow-sm transition sm:p-5"
      style={{
        backgroundColor: 'var(--color-brand-surface)',
        borderColor: 'var(--color-brand-border)',
        opacity: servicio.activo ? 1 : 0.82,
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">
              {servicio.nombre}
            </h3>
            <span
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              style={
                servicio.activo
                  ? {
                      backgroundColor: 'var(--status-success-bg)',
                      borderColor: 'var(--status-success-border)',
                      color: 'var(--status-success-text)',
                    }
                  : {
                      backgroundColor: 'var(--status-warning-bg)',
                      borderColor: 'var(--status-warning-border)',
                      color: 'var(--status-warning-text)',
                    }
              }
            >
              {servicio.activo ? 'Activo' : 'Pausado'}
            </span>
          </div>

          {servicio.descripcion && (
            <p
              className="text-sm"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {servicio.descripcion}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
            <span
              className="inline-flex items-center rounded-lg border px-2.5 py-1"
              style={{
                backgroundColor: 'var(--color-brand-bg)',
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text)',
              }}
            >
              Duración: {formatearDuracionMinutos(servicio.duracion_minutos)}
            </span>
            <span
              className="inline-flex items-center rounded-lg px-2.5 py-1"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              {formatearMonedaARS(servicio.precio_actual)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {pidiendoConfirmacion ? (
            <div
              className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error-border)',
                color: 'var(--status-error-text)',
              }}
            >
              <span className="text-xs font-semibold">¿Eliminar servicio?</span>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onConfirmarEliminar(servicio)}
                className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-85 disabled:opacity-50"
                style={{
                  borderColor: 'var(--status-error-border)',
                  color: 'var(--status-error-text)',
                }}
              >
                {procesando ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onCambiarConfirmacionEliminar(null)}
                className="cursor-pointer text-xs font-medium underline underline-offset-2"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onAbrirEditar(servicio)}
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                style={{
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                Editar
              </button>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onAlternarActivo(servicio)}
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                style={{
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                {procesando
                  ? 'Procesando...'
                  : servicio.activo
                    ? 'Pausar'
                    : 'Reactivar'}
              </button>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onCambiarConfirmacionEliminar(servicio.id)}
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--status-error-bg)',
                  borderColor: 'var(--status-error-border)',
                  color: 'var(--status-error-text)',
                }}
              >
                Eliminar
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
