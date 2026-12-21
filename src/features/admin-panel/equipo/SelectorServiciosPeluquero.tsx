import type { ServicioItem } from '../../../../shared/schemas/servicios';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../../lib/moneda';

export interface SelectorServiciosPeluqueroProps {
  titulo: string;
  tituloEsEncabezado?: boolean;
  subtitulo: string;
  textoTodos?: string;
  textoLimpiar?: string;
  textoCatalogoVacio: string;
  serviciosCatalogo: ServicioItem[];
  seleccionadosIds: string[];
  disabled?: boolean;
  onChange: (nuevosIds: string[]) => void;
}

export function SelectorServiciosPeluquero({
  titulo,
  tituloEsEncabezado = false,
  subtitulo,
  textoTodos = 'Todos',
  textoLimpiar = 'Ninguno',
  textoCatalogoVacio,
  serviciosCatalogo,
  seleccionadosIds,
  disabled = false,
  onChange,
}: SelectorServiciosPeluqueroProps) {
  function alternarServicio(servicioId: string) {
    const proximo = seleccionadosIds.includes(servicioId)
      ? seleccionadosIds.filter((id) => id !== servicioId)
      : [...seleccionadosIds, servicioId];
    onChange(proximo);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {tituloEsEncabezado ? (
            <h4 className="text-sm font-semibold">{titulo}</h4>
          ) : (
            <p className="text-xs font-semibold uppercase tracking-wide">
              {titulo}
            </p>
          )}
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {subtitulo}
          </p>
        </div>

        {serviciosCatalogo.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(serviciosCatalogo.map((s) => s.id))}
              className="cursor-pointer font-semibold underline underline-offset-2"
            >
              {textoTodos}
            </button>
            <span style={{ color: 'var(--color-brand-text-muted)' }}>·</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange([])}
              className="cursor-pointer font-semibold underline underline-offset-2"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {textoLimpiar}
            </button>
          </div>
        )}
      </div>

      {serviciosCatalogo.length === 0 ? (
        <p
          className="mt-3 text-xs"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          {textoCatalogoVacio}
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {serviciosCatalogo.map((servicio) => {
            const marcado = seleccionadosIds.includes(servicio.id);
            return (
              <label
                key={servicio.id}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition"
                style={{
                  backgroundColor: 'var(--color-brand-surface)',
                  borderColor: marcado
                    ? 'var(--color-brand-accent)'
                    : 'var(--color-brand-border)',
                }}
              >
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() => alternarServicio(servicio.id)}
                  disabled={disabled}
                  className="h-4 w-4 cursor-pointer accent-[var(--color-brand-accent)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {servicio.nombre}
                    {!servicio.activo ? ' (pausado)' : ''}
                  </p>
                  <p style={{ color: 'var(--color-brand-text-muted)' }}>
                    {formatearDuracionMinutos(servicio.duracion_minutos)} ·{' '}
                    {formatearMonedaARS(servicio.precio_actual)}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
