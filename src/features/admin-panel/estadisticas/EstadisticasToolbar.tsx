const NOMBRES_MES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export function formatearMesHumanaArgentina(mesIso: string): string {
  const [anioStr, mesStr] = mesIso.split('-');
  const mesIdx = Number(mesStr) - 1;
  const nombre = NOMBRES_MES[mesIdx];
  if (!anioStr || !nombre) return mesIso;
  return `${nombre} de ${anioStr}`;
}

export function desplazarMesIso(mesIso: string, deltaMeses: number): string {
  const [anioStr, mesStr] = mesIso.split('-');
  const totalMeses = Number(anioStr) * 12 + (Number(mesStr) - 1) + deltaMeses;
  const nuevoAnio = Math.floor(totalMeses / 12);
  const nuevoMes = (totalMeses % 12) + 1;
  return `${String(nuevoAnio).padStart(4, '0')}-${String(nuevoMes).padStart(2, '0')}`;
}

export interface EstadisticasToolbarProps {
  esAdmin: boolean;
  nombreUsuario: string;
  fechaDia: string;
  mesPeriodo: string;
  hoyCordoba: string;
  mesActualCordoba: string;
  cargando: boolean;
  onCambiarFechaDia: (nuevaFechaIso: string) => void;
  onCambiarMesPeriodo: (nuevoMesIso: string) => void;
  onRefrescar: () => void;
}

export function EstadisticasToolbar({
  esAdmin,
  nombreUsuario,
  fechaDia,
  mesPeriodo,
  hoyCordoba,
  mesActualCordoba,
  cargando,
  onCambiarFechaDia,
  onCambiarMesPeriodo,
  onRefrescar,
}: EstadisticasToolbarProps) {
  return (
    <section className="ui-card space-y-4 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold sm:text-base">
            {esAdmin
              ? 'Caja y métricas del local'
              : `Métricas personales de ${nombreUsuario}`}
          </h2>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {esAdmin
              ? 'Recaudación calculada únicamente sobre precios históricos congelados en turnos completados.'
              : 'Resumen exclusivo de tus propios trabajos completados, ausencias y cancelaciones.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefrescar}
          disabled={cargando}
          className="ui-btn-secondary w-full py-1.5 text-xs sm:w-auto"
        >
          {cargando ? 'Actualizando...' : '↻ Actualizar'}
        </button>
      </div>

      <div
        className="grid grid-cols-1 gap-4 border-t pt-3.5 sm:grid-cols-2"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        {/* Selector de fecha para Caja del día */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="estadisticas-fecha-dia"
              className="ui-label mb-0"
            >
              Fecha para Caja del día (Hora Argentina)
            </label>
            <button
              type="button"
              disabled={fechaDia === hoyCordoba}
              onClick={() => onCambiarFechaDia(hoyCordoba)}
              className="ui-btn-secondary px-2.5 py-0.5 text-[11px]"
            >
              Hoy
            </button>
          </div>
          <input
            id="estadisticas-fecha-dia"
            type="date"
            value={fechaDia}
            onChange={(e) => {
              if (e.target.value) {
                onCambiarFechaDia(e.target.value);
              }
            }}
            className="ui-input py-2 text-xs sm:text-sm"
          />
        </div>

        {/* Selector y navegación de mes para Caja del mes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="estadisticas-mes" className="ui-label mb-0">
              Período mensual ({formatearMesHumanaArgentina(mesPeriodo)})
            </label>
            <button
              type="button"
              disabled={mesPeriodo === mesActualCordoba}
              onClick={() => onCambiarMesPeriodo(mesActualCordoba)}
              className="ui-btn-secondary px-2.5 py-0.5 text-[11px]"
            >
              Mes actual
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() =>
                onCambiarMesPeriodo(desplazarMesIso(mesPeriodo, -1))
              }
              className="ui-btn-secondary shrink-0 px-3 py-2 text-xs"
            >
              ←
            </button>
            <input
              id="estadisticas-mes"
              type="month"
              value={mesPeriodo}
              onChange={(e) => {
                if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) {
                  onCambiarMesPeriodo(e.target.value);
                }
              }}
              className="ui-input min-w-0 flex-1 py-2 text-xs sm:text-sm"
            />
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() =>
                onCambiarMesPeriodo(desplazarMesIso(mesPeriodo, 1))
              }
              className="ui-btn-secondary shrink-0 px-3 py-2 text-xs"
            >
              →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
