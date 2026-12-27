import type { ServicioPublicoItem } from '../../../shared/schemas/negocio';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';

export interface PublicServiciosSectionProps {
  servicios: readonly ServicioPublicoItem[];
}

function IconoReloj({ className }: { className: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </svg>
  );
}

export function PublicServiciosSection({
  servicios,
}: PublicServiciosSectionProps) {
  if (servicios.length === 0) {
    return null;
  }

  const esUnico = servicios.length === 1;
  const unicoServicio = esUnico ? servicios[0]! : null;

  return (
    <section
      aria-label="Nuestros servicios"
      className="ui-card p-5 shadow-sm sm:p-6"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Nuestros servicios
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Valores actuales y duración estimada de cada atención
          </p>
        </div>

        <span
          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text-muted)',
          }}
        >
          {servicios.length}{' '}
          {servicios.length === 1 ? 'servicio' : 'servicios'}
        </span>
      </div>

      {unicoServicio ? (
        <div className="mx-auto mt-5 max-w-xl">
          <article
            className="flex flex-col gap-3 rounded-2xl border p-6 sm:p-7"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="text-lg font-bold leading-snug sm:text-xl">
                {unicoServicio.nombre}
              </h3>

              <span
                className="shrink-0 rounded-xl border px-3.5 py-1.5 font-mono text-base font-bold sm:text-lg"
                style={{
                  backgroundColor: 'var(--color-brand-surface)',
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                {formatearMonedaARS(unicoServicio.precio_actual)}
              </span>
            </div>

            {unicoServicio.descripcion?.trim() && (
              <p
                className="text-sm leading-relaxed"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {unicoServicio.descripcion.trim()}
              </p>
            )}

            <div
              className="flex items-center gap-2 pt-1 text-sm font-semibold"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              <IconoReloj className="h-4 w-4 shrink-0" />
              <span>
                Duración estimada:{' '}
                {formatearDuracionMinutos(unicoServicio.duracion_minutos)}
              </span>
            </div>
          </article>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {servicios.map((servicio) => (
            <article
              key={servicio.id}
              className="flex flex-col justify-between gap-2 rounded-xl border p-4"
              style={{
                backgroundColor: 'var(--color-brand-bg)',
                borderColor: 'var(--color-brand-border)',
              }}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold leading-snug sm:text-base">
                    {servicio.nombre}
                  </h3>

                  <span
                    className="shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold sm:text-sm"
                    style={{
                      backgroundColor: 'var(--color-brand-surface)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }}
                  >
                    {formatearMonedaARS(servicio.precio_actual)}
                  </span>
                </div>

                {servicio.descripcion?.trim() && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    {servicio.descripcion.trim()}
                  </p>
                )}
              </div>

              <div
                className="flex items-center gap-1.5 pt-1 text-xs font-semibold"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                <IconoReloj className="h-3.5 w-3.5 shrink-0" />
                <span>{formatearDuracionMinutos(servicio.duracion_minutos)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
