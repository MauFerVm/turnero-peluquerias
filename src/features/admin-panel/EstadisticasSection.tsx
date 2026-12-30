import { useEffect, useMemo, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import type {
  EstadisticasAdminData,
  MetricasCajaPeriodo,
} from '../../../shared/schemas/estadisticas';
import { StatusNotice } from '../../components/StatusNotice';
import {
  formatearFechaCortaArgentina,
  formatearFechaHumanaArgentina,
  obtenerHoyCordobaFrontend,
} from '../../lib/fechasCordoba';
import { EstadisticasEquipoSection } from './estadisticas/EstadisticasEquipoSection';
import { EstadisticasPeriodoCard } from './estadisticas/EstadisticasPeriodoCard';
import {
  EstadisticasToolbar,
  formatearMesHumanaArgentina,
} from './estadisticas/EstadisticasToolbar';
import { fetchEstadisticasAdmin } from './estadisticas/estadisticasApi';

export interface EstadisticasSectionProps {
  usuarioActual: UsuarioAutenticadoPublico;
}

const METRICAS_VACIAS: MetricasCajaPeriodo = {
  total_recaudado: 0,
  cantidad_completados: 0,
  cantidad_reservas_completadas: 0,
  cantidad_pasadas_completadas: 0,
  cantidad_ausentes: 0,
  cantidad_cancelados_cliente: 0,
  cantidad_cancelados_peluquero: 0,
};

export function EstadisticasSection({
  usuarioActual,
}: EstadisticasSectionProps) {
  const hoyInicial = useMemo(() => obtenerHoyCordobaFrontend(), []);
  const mesInicial = useMemo(() => hoyInicial.slice(0, 7), [hoyInicial]);
  const esAdmin = usuarioActual.rol === 'admin';

  const [fechaDia, setFechaDia] = useState<string>(hoyInicial);
  const [mesPeriodo, setMesPeriodo] = useState<string>(mesInicial);
  const [refreshTick, setRefreshTick] = useState(0);

  const [datos, setDatos] = useState<EstadisticasAdminData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true);
    setErrorCarga(null);

    fetchEstadisticasAdmin({
      fecha: fechaDia,
      mes: mesPeriodo,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setDatos(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las estadísticas y caja.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fechaDia, mesPeriodo, refreshTick]);

  const hoyCordoba = datos?.hoy_cordoba ?? hoyInicial;
  const mesActualCordoba = datos?.mes_actual_cordoba ?? mesInicial;

  return (
    <div className="space-y-5">
      <StatusNotice
        variant="error"
        title="No se pudieron cargar las estadísticas"
        message={errorCarga}
        onClose={() => setErrorCarga(null)}
      />

      <EstadisticasToolbar
        esAdmin={esAdmin}
        nombreUsuario={`${usuarioActual.nombre} ${usuarioActual.apellido}`.trim()}
        fechaDia={fechaDia}
        mesPeriodo={mesPeriodo}
        hoyCordoba={hoyCordoba}
        mesActualCordoba={mesActualCordoba}
        cargando={cargando}
        onCambiarFechaDia={setFechaDia}
        onCambiarMesPeriodo={setMesPeriodo}
        onRefrescar={() => setRefreshTick((prev) => prev + 1)}
      />

      {cargando && !datos ? (
        <section className="ui-card p-8 text-center shadow-sm">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Calculando caja y métricas del período...
          </p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <EstadisticasPeriodoCard
              titulo="Caja del día"
              subtituloPeriodo={formatearFechaHumanaArgentina(fechaDia)}
              insigniaActual={fechaDia === hoyCordoba ? 'HOY' : null}
              metricas={datos?.dia ?? METRICAS_VACIAS}
            />

            <EstadisticasPeriodoCard
              titulo="Caja del mes"
              subtituloPeriodo={formatearMesHumanaArgentina(mesPeriodo)}
              insigniaActual={
                mesPeriodo === mesActualCordoba ? 'MES ACTUAL' : null
              }
              metricas={datos?.mes ?? METRICAS_VACIAS}
            />
          </div>

          {esAdmin && (
            <EstadisticasEquipoSection
              items={datos?.por_peluquero ?? []}
              etiquetaDia={formatearFechaCortaArgentina(fechaDia)}
              etiquetaMes={formatearMesHumanaArgentina(mesPeriodo)}
            />
          )}
        </>
      )}
    </div>
  );
}
