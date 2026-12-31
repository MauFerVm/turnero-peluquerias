import type { ServicioPublicoItem } from '../../../../shared/schemas/negocio';
import { formatearDuracionMinutos, formatearMonedaARS } from '../../../lib/moneda';
import { construirRutaPublica } from '../../../lib/plantillaLanding';
import { navigate } from '../../../lib/router';
import { Banda } from './Banda';
import { RUTA_RESERVA } from './BandaHero';
import type { TonoBanda } from './bandasTonos';

export interface BandaServiciosProps {
  tono: TonoBanda;
  servicios: readonly ServicioPublicoItem[];
}

/** Servicios (siempre visible): listado horizontal limpio con botón Reservar que preselecciona el servicio. */
export function BandaServicios({ tono, servicios }: BandaServiciosProps) {
  return (
    <Banda
      tono={tono}
      ariaLabel="Nuestros servicios"
      titulo="Nuestros servicios"
      subtitulo="Valores actuales y duración estimada de cada atención"
    >
      {servicios.length === 0 ? (
        <p className="ui-banda-muted text-sm">
          Consultanos por nuestros canales de contacto los servicios disponibles.
        </p>
      ) : (
        <ul className="ui-banda-divide border-y ui-banda-line">
          {servicios.map((servicio) => {
            const descripcion = servicio.descripcion?.trim() || null;
            return (
              <li
                key={servicio.id}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold leading-snug sm:text-lg">
                    {servicio.nombre}
                  </h3>
                  {descripcion && (
                    <p className="ui-banda-muted mt-1 text-sm leading-relaxed">
                      {descripcion}
                    </p>
                  )}
                  <p className="ui-banda-muted mt-1.5 text-xs font-semibold">
                    {formatearDuracionMinutos(servicio.duracion_minutos)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <span className="font-mono text-lg font-bold sm:text-xl">
                    {formatearMonedaARS(servicio.precio_actual)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        construirRutaPublica(RUTA_RESERVA, { servicioId: servicio.id }),
                      )
                    }
                    className="ui-btn-primary"
                  >
                    Reservar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Banda>
  );
}
