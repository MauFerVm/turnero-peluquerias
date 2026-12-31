import { type TouchEvent, useCallback, useEffect, useRef } from 'react';
import type { FotoGaleriaPublicaItem } from '../../../shared/schemas/negocio';

export interface GaleriaLightboxProps {
  fotos: readonly FotoGaleriaPublicaItem[];
  /** Índice de la foto ampliada o `null` si está cerrado. */
  indice: number | null;
  nombreLocal: string;
  onCambiarIndice: (nuevoIndice: number | null) => void;
}

/**
 * Modal Lightbox compartido por las plantillas «clasica» y «bandas»:
 * `object-contain`, flechas ‹ ›, Escape, teclas ← → y swipe táctil.
 */
export function GaleriaLightbox({
  fotos,
  indice,
  nombreLocal,
  onCambiarIndice,
}: GaleriaLightboxProps) {
  const touchStartXRef = useRef<number | null>(null);
  const total = fotos.length;

  const anterior = useCallback(() => {
    if (total <= 1 || indice === null) return;
    onCambiarIndice((indice - 1 + total) % total);
  }, [indice, onCambiarIndice, total]);

  const siguiente = useCallback(() => {
    if (total <= 1 || indice === null) return;
    onCambiarIndice((indice + 1) % total);
  }, [indice, onCambiarIndice, total]);

  useEffect(() => {
    if (indice === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCambiarIndice(null);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        anterior();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        siguiente();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [anterior, indice, onCambiarIndice, siguiente]);

  const foto = indice !== null ? (fotos[indice] ?? null) : null;
  if (!foto || indice === null) {
    return null;
  }

  const descripcion = foto.descripcion?.trim() || null;

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    if (touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) >= 40) {
      if (deltaX > 0) anterior();
      else siguiente();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vista ampliada de galería"
      onClick={() => onCambiarIndice(null)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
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
            Foto {indice + 1} de {total}
          </span>

          <div className="flex items-center gap-1.5">
            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={anterior}
                  aria-label="Foto anterior"
                  className="ui-btn-secondary px-3 py-1 text-xs"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={siguiente}
                  aria-label="Foto siguiente"
                  className="ui-btn-secondary px-3 py-1 text-xs"
                >
                  ›
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onCambiarIndice(null)}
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
            src={foto.url_publica}
            alt={
              descripcion ||
              `Trabajo de ${nombreLocal} (${indice + 1} de ${total})`
            }
            className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
          />
        </div>

        {descripcion && (
          <p
            className="mt-2.5 text-center text-xs sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {descripcion}
          </p>
        )}
      </div>
    </div>
  );
}
