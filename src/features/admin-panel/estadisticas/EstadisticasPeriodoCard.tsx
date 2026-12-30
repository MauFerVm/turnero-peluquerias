import type { MetricasCajaPeriodo } from '../../../../shared/schemas/estadisticas';
import { formatearMonedaARS } from '../../../lib/moneda';

export interface EstadisticasPeriodoCardProps {
  titulo: string;
  subtituloPeriodo: string;
  insigniaActual?: string | null;
  metricas: MetricasCajaPeriodo;
}

export function EstadisticasPeriodoCard({
  titulo,
  subtituloPeriodo,
  insigniaActual,
  metricas,
}: EstadisticasPeriodoCardProps) {
  const totalCancelados =
    metricas.cantidad_cancelados_cliente +
    metricas.cantidad_cancelados_peluquero;

  return (
    <article className="ui-card flex flex-col justify-between gap-4 p-4 shadow-sm sm:p-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">{titulo}</h3>
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {subtituloPeriodo}
            </p>
          </div>

          {insigniaActual && (
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              {insigniaActual}
            </span>
          )}
        </div>

        {/* Monto recaudado sobre precio_historico */}
        <div
          className="rounded-xl border p-3.5"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Total recaudado
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            {formatearMonedaARS(metricas.total_recaudado)}
          </p>
          <p
            className="mt-1 text-[11px]"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Precio histórico congelado · Excluye futuros, ausentes y cancelados
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {/* Desglose de trabajos completados */}
        <div
          className="rounded-xl border p-3"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success-text)',
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>Trabajos completados</span>
            <span className="font-mono text-sm">
              {metricas.cantidad_completados}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2 border-t pt-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--status-success-border)' }}
          >
            <span>
              Reservas web:{' '}
              <strong className="font-mono">
                {metricas.cantidad_reservas_completadas}
              </strong>
            </span>
            <span>
              De pasada:{' '}
              <strong className="font-mono">
                {metricas.cantidad_pasadas_completadas}
              </strong>
            </span>
          </div>
        </div>

        {/* Ausencias y cancelaciones */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div
            className="rounded-xl border px-2 py-2"
            style={{
              backgroundColor:
                metricas.cantidad_ausentes > 0
                  ? 'var(--status-error-bg)'
                  : 'var(--color-brand-bg)',
              borderColor:
                metricas.cantidad_ausentes > 0
                  ? 'var(--status-error-border)'
                  : 'var(--color-brand-border)',
              color:
                metricas.cantidad_ausentes > 0
                  ? 'var(--status-error-text)'
                  : 'var(--color-brand-text)',
            }}
          >
            <p className="font-mono text-sm font-bold">
              {metricas.cantidad_ausentes}
            </p>
            <p className="text-[11px] font-medium">Ausentes</p>
          </div>

          <div
            className="rounded-xl border px-2 py-2"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <p className="font-mono text-sm font-bold">
              {metricas.cantidad_cancelados_cliente}
            </p>
            <p
              className="text-[11px] font-medium"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Canc. cliente
            </p>
          </div>

          <div
            className="rounded-xl border px-2 py-2"
            style={{
              backgroundColor:
                totalCancelados > 0 && metricas.cantidad_cancelados_peluquero > 0
                  ? 'var(--status-warning-bg)'
                  : 'var(--color-brand-bg)',
              borderColor:
                totalCancelados > 0 && metricas.cantidad_cancelados_peluquero > 0
                  ? 'var(--status-warning-border)'
                  : 'var(--color-brand-border)',
              color:
                totalCancelados > 0 && metricas.cantidad_cancelados_peluquero > 0
                  ? 'var(--status-warning-text)'
                  : 'var(--color-brand-text)',
            }}
          >
            <p className="font-mono text-sm font-bold">
              {metricas.cantidad_cancelados_peluquero}
            </p>
            <p className="text-[11px] font-medium">Canc. local</p>
          </div>
        </div>
      </div>
    </article>
  );
}
