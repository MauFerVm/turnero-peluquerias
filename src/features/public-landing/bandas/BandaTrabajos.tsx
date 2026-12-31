import { useCallback, useEffect, useRef, useState } from 'react';
import type { FotoGaleriaPublicaItem } from '../../../../shared/schemas/negocio';
import { GaleriaLightbox } from '../../public-booking/GaleriaLightbox';
import { Banda } from './Banda';
import type { TonoBanda } from './bandasTonos';

export interface BandaTrabajosProps {
  tono: TonoBanda;
  fotos: readonly FotoGaleriaPublicaItem[];
  nombreLocal: string;
}

function useMediaQuery(query: string, valorInicial: boolean): boolean {
  const [coincide, setCoincide] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? valorInicial
      : window.matchMedia(query).matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(query);
    const actualizar = () => setCoincide(mq.matches);
    actualizar();
    mq.addEventListener('change', actualizar);
    return () => mq.removeEventListener('change', actualizar);
  }, [query]);

  return coincide;
}

function TarjetaTrabajo({
  foto,
  indice,
  total,
  nombreLocal,
  onAmpliar,
}: {
  foto: FotoGaleriaPublicaItem;
  indice: number;
  total: number;
  nombreLocal: string;
  onAmpliar: (indice: number) => void;
}) {
  const descripcion = foto.descripcion?.trim() || null;
  const altTexto =
    descripcion || `Trabajo de ${nombreLocal} (${indice + 1} de ${total})`;

  return (
    <figure className="w-full">
      <button
        type="button"
        onClick={() => onAmpliar(indice)}
        aria-label={`Ampliar foto ${indice + 1}${descripcion ? `: ${descripcion}` : ''}`}
        className="group relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-xl border text-left focus:outline-none ui-banda-line"
      >
        <img
          src={foto.url_publica}
          alt={altTexto}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
      </button>

      {descripcion && (
        <figcaption className="mt-2.5 truncate text-center text-xs font-medium leading-snug md:text-left">
          {descripcion}
        </figcaption>
      )}
    </figure>
  );
}

function PuntosIndicadores({
  cantidad,
  activo,
  onElegir,
}: {
  cantidad: number;
  activo: number;
  onElegir: (indice: number) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2"
      role="tablist"
      aria-label="Posición de la galería"
    >
      {Array.from({ length: cantidad }, (_, i) => {
        const esActivo = i === activo;
        return (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={esActivo}
            aria-label={`Ir a la posición ${i + 1} de la galería`}
            onClick={() => onElegir(i)}
            className="h-2 w-2 cursor-pointer rounded-full transition-opacity"
            style={{
              backgroundColor: esActivo
                ? 'var(--color-brand-accent)'
                : 'color-mix(in srgb, var(--banda-fg) 22%, transparent)',
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * Banda 4 — Nuestros trabajos:
 * - Fotos apaisadas `4:3` con epígrafe debajo (centrado en móvil, alineado a la izquierda en escritorio).
 * - Escritorio: flechas circulares `←` y `→` fuera del carrusel + puntos debajo.
 * - Móvil: deslizamiento táctil de 1 foto entera por slide, sin flechas, con puntos + contador `X / N`.
 */
export function BandaTrabajos({ tono, fotos, nombreLocal }: BandaTrabajosProps) {
  const esEscritorio = useMediaQuery('(min-width: 768px)', true);
  const esAncho = useMediaQuery('(min-width: 1024px)', true);
  const [indiceLightbox, setIndiceLightbox] = useState<number | null>(null);

  const total = fotos.length;
  const columnas = esAncho ? 4 : 3;
  const maxInicio = Math.max(0, total - columnas);
  const [inicio, setInicio] = useState(0);
  const inicioSeguro = Math.min(inicio, maxInicio);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const [indiceMovil, setIndiceMovil] = useState(0);

  const irAnterior = useCallback(() => {
    if (maxInicio <= 0) return;
    setInicio((p) => {
      const actual = Math.min(p, maxInicio);
      return actual <= 0 ? maxInicio : actual - 1;
    });
  }, [maxInicio]);

  const irSiguiente = useCallback(() => {
    if (maxInicio <= 0) return;
    setInicio((p) => {
      const actual = Math.min(p, maxInicio);
      return actual >= maxInicio ? 0 : actual + 1;
    });
  }, [maxInicio]);

  function irAIndiceMovil(destino: number) {
    const strip = stripRef.current;
    if (!strip || total <= 1) return;
    const indiceNormalizado = (destino + total) % total;
    strip.scrollTo({
      left: indiceNormalizado * strip.clientWidth,
      behavior: 'smooth',
    });
  }

  function handleScrollMovil() {
    const strip = stripRef.current;
    if (!strip || strip.clientWidth <= 0) return;
    const calculado = Math.round(strip.scrollLeft / strip.clientWidth);
    setIndiceMovil(Math.min(total - 1, Math.max(0, calculado)));
  }

  const anchoTarjetaPct = 100 / columnas;
  const cantidadPuntosEscritorio = Math.max(1, maxInicio + 1);

  return (
    <Banda
      tono={tono}
      ariaLabel="Nuestros trabajos"
      titulo="Nuestros trabajos"
      subtitulo="GALERÍA DE ESTILOS"
    >
      {esEscritorio ? (
        <div>
          <div className="relative flex items-center gap-3 xl:block">
            <button
              type="button"
              onClick={irAnterior}
              disabled={maxInicio === 0}
              aria-label="Ver fotos anteriores"
              className="ui-banda-arrow h-9 w-9 shrink-0 text-sm xl:absolute xl:top-[38%] xl:-left-12 xl:-translate-y-1/2"
            >
              ←
            </button>

            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                className="-mx-2 flex transition-transform duration-300 ease-out"
                style={{
                  transform: `translateX(-${inicioSeguro * anchoTarjetaPct}%)`,
                }}
              >
                {fotos.map((foto, idx) => (
                  <div
                    key={foto.id}
                    className="shrink-0 px-2"
                    style={{ width: `${anchoTarjetaPct}%` }}
                  >
                    <TarjetaTrabajo
                      foto={foto}
                      indice={idx}
                      total={total}
                      nombreLocal={nombreLocal}
                      onAmpliar={setIndiceLightbox}
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={irSiguiente}
              disabled={maxInicio === 0}
              aria-label="Ver fotos siguientes"
              className="ui-banda-arrow h-9 w-9 shrink-0 text-sm xl:absolute xl:top-[38%] xl:-right-12 xl:-translate-y-1/2"
            >
              →
            </button>
          </div>

          {total > 1 && (
            <div className="mt-5">
              <PuntosIndicadores
                cantidad={cantidadPuntosEscritorio}
                activo={inicioSeguro}
                onElegir={setInicio}
              />
            </div>
          )}
        </div>
      ) : (
        <div>
          <div
            ref={stripRef}
            onScroll={handleScrollMovil}
            className="ui-no-scrollbar flex w-full snap-x snap-mandatory overflow-x-auto"
          >
            {fotos.map((foto, idx) => (
              <div
                key={foto.id}
                className="w-full shrink-0 basis-full snap-center"
              >
                <TarjetaTrabajo
                  foto={foto}
                  indice={idx}
                  total={total}
                  nombreLocal={nombreLocal}
                  onAmpliar={setIndiceLightbox}
                />
              </div>
            ))}
          </div>

          {total > 1 && (
            <div className="mt-3.5 flex items-center justify-center gap-2.5">
              <PuntosIndicadores
                cantidad={total}
                activo={indiceMovil}
                onElegir={irAIndiceMovil}
              />
              <span className="ui-banda-muted text-xs font-medium tabular-nums">
                {indiceMovil + 1} / {total}
              </span>
            </div>
          )}
        </div>
      )}

      <GaleriaLightbox
        fotos={fotos}
        indice={indiceLightbox}
        nombreLocal={nombreLocal}
        onCambiarIndice={setIndiceLightbox}
      />
    </Banda>
  );
}
