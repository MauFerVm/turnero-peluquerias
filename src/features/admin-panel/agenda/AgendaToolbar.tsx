import type { VistaAgenda } from '../../../../shared/schemas/agenda';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import {
  formatearFechaCortaArgentina,
  formatearFechaHumanaArgentina,
} from '../../../lib/fechasCordoba';

export interface AgendaToolbarProps {
  vista: VistaAgenda;
  fechaPivote: string;
  fechaDesde: string;
  fechaHasta: string;
  hoyCordoba: string;
  esAdminVistaEquipo: boolean;
  peluqueros: readonly PeluqueroActivoResumen[];
  peluqueroFiltroId: string | null;
  totalTurnos: number;
  cargando: boolean;
  onCambiarVista: (nuevaVista: VistaAgenda) => void;
  onCambiarFecha: (nuevaFechaIso: string) => void;
  onDesplazarPeriodo: (direccion: -1 | 1) => void;
  onIrAHoy: () => void;
  onCambiarPeluquero: (peluqueroId: string | null) => void;
  onRefrescar: () => void;
  onAbrirModalPasada: () => void;
  onIrAHoyVistaDia: () => void;
  deshabilitarPasada?: boolean;
}

export function AgendaToolbar({
  vista,
  fechaPivote,
  fechaDesde,
  fechaHasta,
  hoyCordoba,
  esAdminVistaEquipo,
  peluqueros,
  peluqueroFiltroId,
  totalTurnos,
  cargando,
  onCambiarVista,
  onCambiarFecha,
  onDesplazarPeriodo,
  onIrAHoy,
  onCambiarPeluquero,
  onRefrescar,
  onAbrirModalPasada,
  onIrAHoyVistaDia,
  deshabilitarPasada = false,
}: AgendaToolbarProps) {
  const esHoy =
    vista === 'dia'
      ? fechaPivote === hoyCordoba
      : hoyCordoba >= fechaDesde && hoyCordoba <= fechaHasta;

  const tituloPeriodo =
    vista === 'dia'
      ? formatearFechaHumanaArgentina(fechaPivote)
      : `Semana del ${formatearFechaCortaArgentina(fechaDesde)} al ${formatearFechaCortaArgentina(fechaHasta)}`;

  return (
    <section className="ui-card space-y-4 p-4 shadow-sm sm:p-5">
      {/* Cabecera de acción rápida: alta en 2 clics de cliente de pasada */}
      <div
        className="flex flex-col gap-2.5 border-b pb-3.5 sm:flex-row sm:items-center sm:justify-between"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-sm font-bold sm:text-base">Agenda operativa</h2>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Gestioná asistencia, cancelaciones y clientes sin reserva previa.
          </p>
        </div>

        {esHoy ? (
          <button
            type="button"
            onClick={onAbrirModalPasada}
            disabled={deshabilitarPasada}
            className="ui-btn-primary w-full py-2 text-xs sm:w-auto sm:text-sm"
          >
            + Cliente de pasada
          </button>
        ) : (
          <button
            type="button"
            onClick={onIrAHoyVistaDia}
            className="ui-btn-primary w-full py-2 text-xs sm:w-auto sm:text-sm"
          >
            Ir a hoy
          </button>
        )}
      </div>

      {/* Fila superior: selector Día/Semana + navegación Anterior / Hoy / Siguiente */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Modo de visualización de agenda"
          className="grid grid-cols-2 gap-1.5 rounded-xl border p-1 sm:inline-flex"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          {(['dia', 'semana'] as const).map((modo) => {
            const activo = vista === modo;
            return (
              <button
                key={modo}
                type="button"
                aria-pressed={activo}
                onClick={() => onCambiarVista(modo)}
                className="cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold transition sm:text-sm"
                style={
                  activo
                    ? {
                        backgroundColor: 'var(--color-brand-primary)',
                        color: 'var(--color-brand-primary-fg)',
                      }
                    : {
                        color: 'var(--color-brand-text-muted)',
                      }
                }
              >
                {modo === 'dia' ? 'Día' : 'Semana'}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDesplazarPeriodo(-1)}
            className="ui-btn-secondary flex-1 py-1.5 text-xs sm:flex-none"
          >
            ← Anterior
          </button>
          <button
            type="button"
            onClick={onIrAHoy}
            disabled={vista === 'dia' && fechaPivote === hoyCordoba}
            className="ui-btn-secondary flex-1 py-1.5 text-xs sm:flex-none"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => onDesplazarPeriodo(1)}
            className="ui-btn-secondary flex-1 py-1.5 text-xs sm:flex-none"
          >
            Siguiente →
          </button>
          <button
            type="button"
            onClick={onRefrescar}
            disabled={cargando}
            aria-label="Actualizar agenda"
            className="ui-btn-secondary py-1.5 text-xs"
          >
            {cargando ? 'Cargando...' : '↻ Actualizar'}
          </button>
        </div>
      </div>

      {/* Fila intermedia: selector de fecha + filtro por profesional (solo admin) */}
      <div
        className={`grid grid-cols-1 gap-3 border-t pt-3.5 ${
          esAdminVistaEquipo ? 'sm:grid-cols-2' : ''
        }`}
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <label htmlFor="agenda-fecha-selector" className="ui-label mb-1">
            Fecha de referencia (Hora Argentina)
          </label>
          <input
            id="agenda-fecha-selector"
            type="date"
            value={fechaPivote}
            onChange={(e) => {
              if (e.target.value) {
                onCambiarFecha(e.target.value);
              }
            }}
            className="ui-input py-2 text-xs sm:text-sm"
          />
        </div>

        {esAdminVistaEquipo && (
          <div>
            <label
              htmlFor="agenda-peluquero-selector"
              className="ui-label mb-1"
            >
              Filtrar por profesional
            </label>
            <select
              id="agenda-peluquero-selector"
              value={peluqueroFiltroId ?? ''}
              onChange={(e) =>
                onCambiarPeluquero(e.target.value ? e.target.value : null)
              }
              className="ui-input py-2 text-xs sm:text-sm"
            >
              <option value="">Todo el equipo</option>
              {peluqueros.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} {p.apellido}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Resumen del período visible */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold">{tituloPeriodo}</p>
          {esHoy && (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              {vista === 'dia' ? 'HOY' : 'SEMANA ACTUAL'}
            </span>
          )}
        </div>

        <span
          className="text-xs font-semibold"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          {totalTurnos} {totalTurnos === 1 ? 'turno' : 'turnos'}
        </span>
      </div>
    </section>
  );
}
