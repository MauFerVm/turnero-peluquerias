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
    typeof window === 'undefined' ? valorInicial : window.matchMedia(query).matches,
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

function Miniatura({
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
  return (
    <button
      type="button"
      onClick={() => onAmpliar(indice)}
      aria-label={`Ampliar foto ${indice + 1}${descripcion ? `: ${descripcion}` : ''}`}
      className="group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-xl border text-left focus:outline-none ui-banda-line"
    >
      <img
        src={foto.url_publica}
        alt={descripcion || `Trabajo de ${nombreLocal} (${indice + 1} de ${total})`}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
      />
      {descripcion && (
        <span
          className="absolute inset-x-2 bottom-2 truncate rounded-lg border px-2 py-1 text-[11px] font-medium"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--color-brand-surface) 90%, transparent)',
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text)',
          }}
        >
          {descripcion}
        </span>
      )}
    </button>
  );
}

function Indicadores({
  cantidad,
  activo,
  onElegir,
}: {
  cantidad: number;
  activo: number;
  onElegir: (indice: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" role="tablist">
      {Array.from({ length: cantidad }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === activo}
          aria-label={`Ir a la posición ${i + 1} de la galería`}
          onClick={() => onElegir(i)}
          className="h-2.5 cursor-pointer rounded-full border transition-all"
          style={
            i === activo
              ? {
                  width: '1.75rem',
                  backgroundColor: 'var(--color-brand-accent)',
                  borderColor: 'var(--color-brand-accent)',
                }
              : {
                  width: '0.625rem',
                  backgroundColor: 'transparent',
                  borderColor: 'var(--banda-line)',
                }
          }
        />
      ))}
    </div>
  );
}

/**
 * Nuestros trabajos: escritorio → [←] [carrusel] [→] con flechas por fuera del área de fotos;
 * móvil → tira con deslizamiento horizontal (scroll-snap) y controles discretos debajo.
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

  const irAnterior = useCallback(
    () => setInicio((p) => (Math.min(p, maxInicio) <= 0 ? maxInicio : Math.min(p, maxInicio) - 1)),
    [maxInicio],
  );
  const irSiguiente = useCallback(
    () => setInicio((p) => (Math.min(p, maxInicio) >= maxInicio ? 0 : Math.min(p, maxInicio) + 1)),
    [maxInicio],
  );

  function desplazarMovil(direccion: -1 | 1) {
    const strip = stripRef.current;
    const primero = strip?.firstElementChild as HTMLElement | null;
    if (!strip || !primero) return;
    strip.scrollBy({ left: direccion * (primero.offsetWidth + 12), behavior: 'smooth' });
  }

  function irAIndiceMovil(i: number) {
    const strip = stripRef.current;
    const hijo = strip?.children[i] as HTMLElement | undefined;
    if (!strip || !hijo) return;
    strip.scrollTo({ left: hijo.offsetLeft - strip.offsetLeft, behavior: 'smooth' });
  }

  function handleScrollMovil() {
    const strip = stripRef.current;
    const primero = strip?.firstElementChild as HTMLElement | null;
    if (!strip || !primero) return;
    const paso = primero.offsetWidth + 12;
    setIndiceMovil(Math.min(total - 1, Math.max(0, Math.round(strip.scrollLeft / paso))));
  }

  const hayDesplazamiento = esEscritorio ? maxInicio > 0 : total > 1;
  const anchoTarjetaPct = 100 / columnas;

  return (
    <Banda
      tono={tono}
      ariaLabel="Nuestros trabajos"
      titulo="Nuestros trabajos"
      subtitulo="Tocá cualquier foto para ampliarla"
    >
      {esEscritorio ? (
        <div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={irAnterior}
              disabled={maxInicio === 0}
              aria-label="Ver fotos anteriores"
              className="ui-banda-btn h-11 w-11 shrink-0 rounded-full p-0 text-xl"
            >
              ←
            </button>

            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                className="-mx-1.5 flex transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${inicioSeguro * anchoTarjetaPct}%)` }}
              >
                {fotos.map((foto, idx) => (
                  <div
                    key={foto.id}
                    className="shrink-0 px-1.5"
                    style={{ width: `${anchoTarjetaPct}%` }}
                  >
                    <Miniatura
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
              className="ui-banda-btn h-11 w-11 shrink-0 rounded-full p-0 text-xl"
            >
              →
            </button>
          </div>

          {maxInicio > 0 && (
            <div className="mt-4">
              <Indicadores cantidad={maxInicio + 1} activo={inicioSeguro} onElegir={setInicio} />
            </div>
          )}
        </div>
      ) : (
        <div>
          <div
            ref={stripRef}
            onScroll={handleScrollMovil}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1"
          >
            {fotos.map((foto, idx) => (
              <div key={foto.id} className="w-[72%] shrink-0 snap-center">
                <Miniatura
                  foto={foto}
                  indice={idx}
                  total={total}
                  nombreLocal={nombreLocal}
                  onAmpliar={setIndiceLightbox}
                />
              </div>
            ))}
          </div>

          {hayDesplazamiento && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => desplazarMovil(-1)}
                aria-label="Foto anterior"
                className="ui-banda-btn h-8 w-8 rounded-full p-0 text-base"
              >
                ←
              </button>
              <Indicadores cantidad={total} activo={indiceMovil} onElegir={irAIndiceMovil} />
              <button
                type="button"
                onClick={() => desplazarMovil(1)}
                aria-label="Foto siguiente"
                className="ui-banda-btn h-8 w-8 rounded-full p-0 text-base"
              >
                →
              </button>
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
