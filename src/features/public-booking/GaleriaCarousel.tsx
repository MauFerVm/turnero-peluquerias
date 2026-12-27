import { type TouchEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { FotoGaleriaPublicaItem } from '../../../shared/schemas/negocio';

export interface GaleriaCarouselProps {
  fotos: readonly FotoGaleriaPublicaItem[];
  nombreLocal: string;
}

function useColumnasVisiblesCarrusel(): number {
  const [columnas, setColumnas] = useState<number>(() => {
    if (typeof window === 'undefined') return 4;
    return window.matchMedia('(min-width: 1024px)').matches ? 4 : 2;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const actualizar = () => setColumnas(mq.matches ? 4 : 2);
    actualizar();
    mq.addEventListener('change', actualizar);
    return () => mq.removeEventListener('change', actualizar);
  }, []);

  return columnas;
}

/**
 * Carrusel público multi-tarjeta + modal Lightbox:
 * - Muestra hasta 4 miniaturas a la vez en escritorio (`>= 1024px`) y 2 en tablet/móvil,
 *   con desplazamiento horizontal suave vía CSS (`translateX` + `transition-transform`),
 *   `object-cover` y `loading="lazy"` sin librerías externas.
 * - Si hay menos de 4 fotos (ej. 2), renderiza solo las existentes sin duplicar ni rellenar.
 * - Flechas `‹` y `›` flotando a los costados a la altura de las fotos, contador `X / total`
 *   arriba a la derecha, píldora alargada abajo a la derecha y Lightbox (`object-contain`).
 */
export function GaleriaCarousel({ fotos, nombreLocal }: GaleriaCarouselProps) {
  const columnasMax = useColumnasVisiblesCarrusel();
  const [inicioVentana, setInicioVentana] = useState(0);
  const [indiceLightbox, setIndiceLightbox] = useState<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const total = fotos.length;
  const visiblesCount = Math.min(total, columnasMax);
  const maxInicio = Math.max(0, total - columnasMax);
  const inicioSeguro = Math.min(inicioVentana, maxInicio);
  const hayDesplazamiento = maxInicio > 0;
  const finVisible = Math.min(total, inicioSeguro + visiblesCount);

  const desplazarCarruselAnterior = useCallback(() => {
    if (maxInicio <= 0) return;
    setInicioVentana((prev) => {
      const actual = Math.min(prev, maxInicio);
      return actual <= 0 ? maxInicio : actual - 1;
    });
  }, [maxInicio]);

  const desplazarCarruselSiguiente = useCallback(() => {
    if (maxInicio <= 0) return;
    setInicioVentana((prev) => {
      const actual = Math.min(prev, maxInicio);
      return actual >= maxInicio ? 0 : actual + 1;
    });
  }, [maxInicio]);

  const lightboxAnterior = useCallback(() => {
    if (total <= 1) return;
    setIndiceLightbox((prev) =>
      prev === null ? null : (prev - 1 + total) % total,
    );
  }, [total]);

  const lightboxSiguiente = useCallback(() => {
    if (total <= 1) return;
    setIndiceLightbox((prev) => (prev === null ? null : (prev + 1) % total));
  }, [total]);

  useEffect(() => {
    if (indiceLightbox === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIndiceLightbox(null);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        lightboxAnterior();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        lightboxSiguiente();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [indiceLightbox, lightboxAnterior, lightboxSiguiente]);

  if (total === 0) {
    return null;
  }

  const cantidadPasos = maxInicio + 1;
  const anchoTarjetaPct = 100 / columnasMax;
  const desplazamientoPct = inicioSeguro * anchoTarjetaPct;

  const fotoLightbox =
    indiceLightbox !== null ? (fotos[indiceLightbox] ?? null) : null;
  const descripcionLightbox = fotoLightbox?.descripcion?.trim() || null;

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(
    event: TouchEvent<HTMLElement>,
    modo: 'carrusel' | 'lightbox',
  ) {
    if (touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;

    if (Math.abs(deltaX) >= 40) {
      if (modo === 'lightbox') {
        if (deltaX > 0) lightboxAnterior();
        else lightboxSiguiente();
      } else if (hayDesplazamiento) {
        if (deltaX > 0) desplazarCarruselAnterior();
        else desplazarCarruselSiguiente();
      }
    }
  }

  return (
    <>
      <section aria-label="Galería de trabajos" className="ui-card p-5 shadow-sm sm:p-6">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight sm:text-lg">
              Nuestros trabajos
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
              Tocá cualquier foto para ampliarla
            </p>
          </div>

          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            {finVisible} / {total}
          </span>
        </div>

        <div
          className="relative"
          onTouchStart={handleTouchStart}
          onTouchEnd={(e) => handleTouchEnd(e, 'carrusel')}
        >
          <div className="-mx-1.5 overflow-hidden">
            <div
              className="flex w-full transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${desplazamientoPct}%)` }}
            >
              {fotos.map((foto, idx) => {
                const descripcionLimpia = foto.descripcion?.trim() || null;
                const altTexto =
                  descripcionLimpia ||
                  `Trabajo de ${nombreLocal} (${idx + 1} de ${total})`;

                return (
                  <div
                    key={foto.id}
                    className="shrink-0 px-1.5"
                    style={{ width: `${anchoTarjetaPct}%` }}
                  >
                    <button
                      type="button"
                      onClick={() => setIndiceLightbox(idx)}
                      aria-label={`Ampliar foto ${idx + 1}${descripcionLimpia ? `: ${descripcionLimpia}` : ''}`}
                      className="group relative aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-xl border text-left focus:outline-none"
                      style={{
                        backgroundColor: 'var(--color-brand-bg)',
                        borderColor: 'var(--color-brand-border)',
                      }}
                    >
                      <img
                        src={foto.url_publica}
                        alt={altTexto}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />

                      {descripcionLimpia && (
                        <span
                          className="absolute inset-x-2 bottom-2 truncate rounded-lg border px-2 py-1 text-[11px] font-medium shadow-sm"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--color-brand-surface) 88%, transparent)',
                            borderColor: 'var(--color-brand-border)',
                            color: 'var(--color-brand-text)',
                          }}
                        >
                          {descripcionLimpia}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {hayDesplazamiento && (
            <>
              <button
                type="button"
                onClick={desplazarCarruselAnterior}
                aria-label="Ver fotos anteriores"
                className="ui-btn-secondary absolute top-1/2 left-2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full p-0 text-base shadow-md"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={desplazarCarruselSiguiente}
                aria-label="Ver fotos siguientes"
                className="ui-btn-secondary absolute top-1/2 right-2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full p-0 text-base shadow-md"
              >
                ›
              </button>
            </>
          )}
        </div>

        <div
          className="mt-3.5 flex flex-wrap items-center justify-end gap-1.5"
          role="tablist"
          aria-label="Posición del carrusel"
        >
          {Array.from({ length: cantidadPasos }, (_, paso) => {
            const activa = paso === inicioSeguro;
            return (
              <button
                key={paso}
                type="button"
                role="tab"
                aria-selected={activa}
                aria-label={`Ir al tramo ${paso + 1} de la galería`}
                onClick={() => setInicioVentana(paso)}
                className="h-2.5 cursor-pointer rounded-full border transition-all"
                style={
                  activa
                    ? {
                        width: '1.75rem',
                        backgroundColor: 'var(--color-brand-accent)',
                        borderColor: 'var(--color-brand-accent)',
                      }
                    : {
                        width: '0.625rem',
                        backgroundColor: 'var(--color-brand-bg)',
                        borderColor: 'var(--color-brand-border)',
                      }
                }
              />
            );
          })}
        </div>
      </section>

      {fotoLightbox && indiceLightbox !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de galería"
          onClick={() => setIndiceLightbox(null)}
          onTouchStart={handleTouchStart}
          onTouchEnd={(e) => handleTouchEnd(e, 'lightbox')}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-3 sm:p-6"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--color-brand-bg) 16%, var(--color-brand-text) 84%)',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-card flex max-h-[92vh] w-full max-w-4xl flex-col p-3 shadow-2xl sm:p-4"
          >
            <div
              className="flex items-center justify-between gap-3 border-b pb-2.5"
              style={{ borderColor: 'var(--color-brand-border)' }}
            >
              <span
                className="font-mono text-xs font-semibold"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Foto {indiceLightbox + 1} de {total}
              </span>

              <div className="flex items-center gap-1.5">
                {total > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={lightboxAnterior}
                      aria-label="Foto anterior"
                      className="ui-btn-secondary px-3 py-1 text-xs"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={lightboxSiguiente}
                      aria-label="Foto siguiente"
                      className="ui-btn-secondary px-3 py-1 text-xs"
                    >
                      ›
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setIndiceLightbox(null)}
                  className="ui-btn-primary px-3 py-1 text-xs"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div
              className="mt-3 flex min-h-0 flex-1 items-center justify-center rounded-xl p-2"
              style={{ backgroundColor: 'var(--color-brand-bg)' }}
            >
              <img
                src={fotoLightbox.url_publica}
                alt={
                  descripcionLightbox ||
                  `Trabajo de ${nombreLocal} (${indiceLightbox + 1} de ${total})`
                }
                className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>

            {descripcionLightbox && (
              <p
                className="mt-2.5 text-center text-xs sm:text-sm"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {descripcionLightbox}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
