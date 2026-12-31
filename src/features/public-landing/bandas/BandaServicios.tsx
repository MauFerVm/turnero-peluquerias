import type { ServicioPublicoItem } from '../../../../shared/schemas/negocio';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../../lib/moneda';
import { construirRutaPublica } from '../../../lib/plantillaLanding';
import { navigate } from '../../../lib/router';
import { Banda } from './Banda';
import { RUTA_RESERVA } from './BandaHero';
import type { TonoBanda } from './bandasTonos';

export interface BandaServiciosProps {
  tono: TonoBanda;
  servicios: readonly ServicioPublicoItem[];
}

/**
 * Banda 2 — Nuestros servicios:
 * - Escritorio (`>= md`): una sola línea horizontal (Nombre | Descripción | · Duración | Precio | Reservar).
 * - Móvil (`< md`): Línea 1 (Nombre + Precio), Línea 2 opcional (Descripción suave), Línea 3 (Duración sin `·` + Reservar).
 */
export function BandaServicios({ tono, servicios }: BandaServiciosProps) {
  return (
    <Banda
      tono={tono}
      ariaLabel="Nuestros servicios"
      titulo="Nuestros servicios"
      subtitulo="VALORES Y DURACIÓN"
    >
      {servicios.length === 0 ? (
        <p className="ui-banda-muted text-sm">
          Consultanos por nuestros canales de contacto los servicios disponibles.
        </p>
      ) : (
        <ul className="ui-banda-divide border-y ui-banda-line">
          {servicios.map((servicio) => {
            const descripcion = servicio.descripcion?.trim() || null;
            const duracion = formatearDuracionMinutos(servicio.duracion_minutos);
            const precio = formatearMonedaARS(servicio.precio_actual);
            const handleReservar = () =>
              navigate(
                construirRutaPublica(RUTA_RESERVA, {
                  servicioId: servicio.id,
                }),
              );

            return (
              <li key={servicio.id} className="py-4 md:py-3.5">
                {/* Móvil (< md) */}
                <div className="space-y-2.5 md:hidden">
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-base font-bold leading-snug">
                        {servicio.nombre}
                      </h3>
                      <span className="shrink-0 text-base font-bold tabular-nums">
                        {precio}
                      </span>
                    </div>
                    {descripcion && (
                      <p className="ui-banda-muted mt-1 text-sm leading-snug">
                        {descripcion}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="ui-banda-muted text-xs font-medium">
                      {duracion}
                    </span>
                    <button
                      type="button"
                      onClick={handleReservar}
                      className="ui-banda-pill-dark shrink-0"
                    >
                      Reservar
                    </button>
                  </div>
                </div>

                {/* Escritorio (>= md) */}
                <div className="hidden md:grid md:grid-cols-[minmax(10rem,13.5rem)_minmax(0,1fr)_auto_auto_auto] md:items-center md:gap-6">
                  <h3 className="text-base font-bold leading-snug">
                    {servicio.nombre}
                  </h3>

                  <p className="ui-banda-muted text-sm leading-relaxed">
                    {descripcion ?? ''}
                  </p>

                  <span className="ui-banda-muted whitespace-nowrap text-xs font-medium">
                    · {duracion}
                  </span>

                  <span className="whitespace-nowrap text-right text-base font-bold tabular-nums">
                    {precio}
                  </span>

                  <button
                    type="button"
                    onClick={handleReservar}
                    className="ui-banda-pill-dark shrink-0"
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
