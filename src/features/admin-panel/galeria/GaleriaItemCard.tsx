import { type FormEvent, useState } from 'react';
import {
  type GaleriaImagenAdminItem,
  MAX_LARGO_DESCRIPCION_GALERIA,
} from '../../../../shared/schemas/galeria';

export interface GaleriaItemCardProps {
  imagen: GaleriaImagenAdminItem;
  posicion: number;
  esPrimera: boolean;
  esUltima: boolean;
  bloqueadoGlobal: boolean;
  procesandoEsta: boolean;
  onMover: (direccion: -1 | 1) => void;
  onGuardarDescripcion: (
    imagenId: string,
    nuevaDescripcion: string | null,
  ) => Promise<boolean>;
  onEliminar: (imagenId: string) => Promise<boolean>;
}

export function GaleriaItemCard({
  imagen,
  posicion,
  esPrimera,
  esUltima,
  bloqueadoGlobal,
  procesandoEsta,
  onMover,
  onGuardarDescripcion,
  onEliminar,
}: GaleriaItemCardProps) {
  const [modo, setModo] = useState<'vista' | 'editar' | 'confirmar_eliminar'>(
    'vista',
  );
  const [borradorDescripcion, setBorradorDescripcion] = useState(
    imagen.descripcion ?? '',
  );

  const descripcionActual = imagen.descripcion?.trim() || null;
  const deshabilitado = bloqueadoGlobal || procesandoEsta;

  function abrirEdicion() {
    setBorradorDescripcion(imagen.descripcion ?? '');
    setModo('editar');
  }

  async function handleSubmitDescripcion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deshabilitado) return;

    const limpio = borradorDescripcion.trim();
    const ok = await onGuardarDescripcion(
      imagen.id,
      limpio.length > 0 ? limpio : null,
    );
    if (ok) {
      setModo('vista');
    }
  }

  async function handleConfirmarEliminar() {
    if (deshabilitado) return;
    const ok = await onEliminar(imagen.id);
    if (ok) {
      setModo('vista');
    }
  }

  return (
    <article
      className="flex flex-col justify-between overflow-hidden rounded-xl border transition"
      style={{
        backgroundColor: 'var(--color-brand-bg)',
        borderColor: 'var(--color-brand-border)',
      }}
    >
      <div>
        {/* Miniatura con número de posición y controles rápidos de orden */}
        <div className="relative aspect-[4/5] w-full">
          <img
            src={imagen.url_publica}
            alt={descripcionActual || `Foto de galería #${posicion}`}
            loading="lazy"
            className="h-full w-full object-cover"
          />

          <span
            className="absolute top-2 left-2 rounded-lg border px-2.5 py-0.5 font-mono text-xs font-bold shadow-sm"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--color-brand-surface) 92%, transparent)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text)',
            }}
          >
            #{posicion}
          </span>

          <div className="absolute top-2 right-2 flex items-center gap-1">
            <button
              type="button"
              disabled={esPrimera || deshabilitado}
              onClick={() => onMover(-1)}
              aria-label={`Subir posición de la foto #${posicion}`}
              title="Subir posición (↑)"
              className="ui-btn-secondary px-2.5 py-1 font-mono text-xs shadow-sm"
            >
              ↑
            </button>
            <button
              type="button"
              disabled={esUltima || deshabilitado}
              onClick={() => onMover(1)}
              aria-label={`Bajar posición de la foto #${posicion}`}
              title="Bajar posición (↓)"
              className="ui-btn-secondary px-2.5 py-1 font-mono text-xs shadow-sm"
            >
              ↓
            </button>
          </div>
        </div>

        {/* Bloque de descripción o editor inline */}
        <div className="p-3">
          {modo === 'editar' ? (
            <form
              onSubmit={(e) => void handleSubmitDescripcion(e)}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`editar-desc-${imagen.id}`}
                  className="ui-label mb-0 text-[11px]"
                >
                  Descripción
                </label>
                <span
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--color-brand-text-muted)' }}
                >
                  {borradorDescripcion.length}/{MAX_LARGO_DESCRIPCION_GALERIA}
                </span>
              </div>

              <input
                id={`editar-desc-${imagen.id}`}
                type="text"
                maxLength={MAX_LARGO_DESCRIPCION_GALERIA}
                value={borradorDescripcion}
                disabled={deshabilitado}
                onChange={(e) => setBorradorDescripcion(e.target.value)}
                placeholder="Dejar vacío para quitar epígrafe"
                className="ui-input py-1.5 text-xs"
              />

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  disabled={deshabilitado}
                  onClick={() => setModo('vista')}
                  className="ui-btn-secondary px-2.5 py-1 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={deshabilitado}
                  className="ui-btn-primary px-3 py-1 text-xs"
                >
                  {procesandoEsta ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          ) : descripcionActual ? (
            <p className="line-clamp-2 text-xs font-medium leading-relaxed">
              {descripcionActual}
            </p>
          ) : (
            <p
              className="text-xs italic"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Sin descripción
            </p>
          )}
        </div>
      </div>

      {/* Pie de acciones: Editar / Eliminar con confirmación inline */}
      {modo !== 'editar' && (
        <div
          className="border-t px-3 py-2.5"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          {modo === 'confirmar_eliminar' ? (
            <div className="space-y-2">
              <p className="text-xs font-bold">¿Eliminar esta foto?</p>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  disabled={deshabilitado}
                  onClick={() => setModo('vista')}
                  className="ui-btn-secondary px-2.5 py-1 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deshabilitado}
                  onClick={() => void handleConfirmarEliminar()}
                  className="cursor-pointer rounded-xl border px-3 py-1 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--status-error-bg)',
                    borderColor: 'var(--status-error-border)',
                    color: 'var(--status-error-text)',
                  }}
                >
                  {procesandoEsta ? 'Eliminando...' : 'Sí, eliminar'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={deshabilitado}
                onClick={abrirEdicion}
                className="ui-btn-secondary flex-1 px-2.5 py-1 text-xs"
              >
                Editar
              </button>
              <button
                type="button"
                disabled={deshabilitado}
                onClick={() => setModo('confirmar_eliminar')}
                className="flex-1 cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-semibold transition hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--status-error-bg)',
                  borderColor: 'var(--status-error-border)',
                  color: 'var(--status-error-text)',
                }}
              >
                Eliminar
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
