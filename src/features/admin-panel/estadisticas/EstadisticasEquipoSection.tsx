import type { EstadisticasPorPeluqueroItem } from '../../../../shared/schemas/estadisticas';
import { formatearMonedaARS } from '../../../lib/moneda';

export interface EstadisticasEquipoSectionProps {
  items: readonly EstadisticasPorPeluqueroItem[];
  etiquetaDia: string;
  etiquetaMes: string;
}

export function EstadisticasEquipoSection({
  items,
  etiquetaDia,
  etiquetaMes,
}: EstadisticasEquipoSectionProps) {
  return (
    <section className="ui-card space-y-4 p-4 shadow-sm sm:p-5">
      <div>
        <h3 className="text-base font-bold">Desglose por profesional</h3>
        <p
          className="text-xs"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Ordenado por recaudación mensual descendente ({etiquetaMes}). La suma
          individual coincide con el total del local.
        </p>
      </div>

      {items.length === 0 ? (
        <div
          className="rounded-xl border p-5 text-center text-xs"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text-muted)',
          }}
        >
          No hay profesionales ni turnos registrados en este período.
        </div>
      ) : (
        <>
          {/* Vista móvil: tarjetas apiladas */}
          <div className="space-y-3 md:hidden">
            {items.map((item) => (
              <article
                key={item.peluquero.id}
                className="space-y-3 rounded-xl border p-3.5"
                style={{
                  backgroundColor: 'var(--color-brand-bg)',
                  borderColor: 'var(--color-brand-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">
                    {item.peluquero.nombre} {item.peluquero.apellido}
                  </p>
                  {!item.peluquero.activo && (
                    <span
                      className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor: 'var(--status-warning-bg)',
                        borderColor: 'var(--status-warning-border)',
                        color: 'var(--status-warning-text)',
                      }}
                    >
                      Inactivo
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className="rounded-lg border p-2.5"
                    style={{
                      backgroundColor: 'var(--color-brand-surface)',
                      borderColor: 'var(--color-brand-border)',
                    }}
                  >
                    <p
                      className="text-[11px] font-semibold"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      Día ({etiquetaDia})
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {formatearMonedaARS(item.dia.total_recaudado)}
                    </p>
                    <p
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      {item.dia.cantidad_completados} compl. (
                      {item.dia.cantidad_reservas_completadas} web ·{' '}
                      {item.dia.cantidad_pasadas_completadas} pas.)
                    </p>
                  </div>

                  <div
                    className="rounded-lg border p-2.5"
                    style={{
                      backgroundColor: 'var(--color-brand-surface)',
                      borderColor: 'var(--color-brand-border)',
                    }}
                  >
                    <p
                      className="text-[11px] font-semibold"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      Mes
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {formatearMonedaARS(item.mes.total_recaudado)}
                    </p>
                    <p
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      {item.mes.cantidad_completados} compl. (
                      {item.mes.cantidad_reservas_completadas} web ·{' '}
                      {item.mes.cantidad_pasadas_completadas} pas.)
                    </p>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]"
                  style={{
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text-muted)',
                  }}
                >
                  <span>
                    Ausentes (día/mes):{' '}
                    <strong style={{ color: 'var(--color-brand-text)' }}>
                      {item.dia.cantidad_ausentes} /{' '}
                      {item.mes.cantidad_ausentes}
                    </strong>
                  </span>
                  <span>
                    Canc. mes (cli/loc):{' '}
                    <strong style={{ color: 'var(--color-brand-text)' }}>
                      {item.mes.cantidad_cancelados_cliente} /{' '}
                      {item.mes.cantidad_cancelados_peluquero}
                    </strong>
                  </span>
                </div>
              </article>
            ))}
          </div>

          {/* Vista escritorio: tabla limpia */}
          <div
            className="hidden overflow-x-auto rounded-xl border md:block"
            style={{ borderColor: 'var(--color-brand-border)' }}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b font-semibold"
                  style={{
                    backgroundColor: 'var(--color-brand-bg)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text-muted)',
                  }}
                >
                  <th className="px-3.5 py-2.5">Profesional</th>
                  <th className="px-3.5 py-2.5">Caja del día ({etiquetaDia})</th>
                  <th className="px-3.5 py-2.5">Caja del mes</th>
                  <th className="px-3.5 py-2.5 text-center">
                    Ausentes (Día / Mes)
                  </th>
                  <th className="px-3.5 py-2.5 text-center">
                    Canc. Mes (Cli. / Loc.)
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.peluquero.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--color-brand-border)' }}
                  >
                    <td className="px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">
                          {item.peluquero.nombre} {item.peluquero.apellido}
                        </span>
                        {!item.peluquero.activo && (
                          <span
                            className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase"
                            style={{
                              backgroundColor: 'var(--status-warning-bg)',
                              borderColor: 'var(--status-warning-border)',
                              color: 'var(--status-warning-text)',
                            }}
                          >
                            Inactivo
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <p className="font-mono text-sm font-bold">
                        {formatearMonedaARS(item.dia.total_recaudado)}
                      </p>
                      <p style={{ color: 'var(--color-brand-text-muted)' }}>
                        {item.dia.cantidad_completados} compl. (
                        {item.dia.cantidad_reservas_completadas} web ·{' '}
                        {item.dia.cantidad_pasadas_completadas} pas.)
                      </p>
                    </td>

                    <td className="px-3.5 py-3">
                      <p className="font-mono text-sm font-bold">
                        {formatearMonedaARS(item.mes.total_recaudado)}
                      </p>
                      <p style={{ color: 'var(--color-brand-text-muted)' }}>
                        {item.mes.cantidad_completados} compl. (
                        {item.mes.cantidad_reservas_completadas} web ·{' '}
                        {item.mes.cantidad_pasadas_completadas} pas.)
                      </p>
                    </td>

                    <td className="px-3.5 py-3 text-center font-mono font-semibold">
                      {item.dia.cantidad_ausentes} / {item.mes.cantidad_ausentes}
                    </td>

                    <td className="px-3.5 py-3 text-center font-mono font-semibold">
                      {item.mes.cantidad_cancelados_cliente} /{' '}
                      {item.mes.cantidad_cancelados_peluquero}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
