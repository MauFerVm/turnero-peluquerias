import { useCallback, useEffect, useState } from 'react';
import type { GaleriaImagenAdminItem } from '../../../shared/schemas/galeria';
import { StatusNotice } from '../../components/StatusNotice';
import { GaleriaUploadCard } from './galeria/GaleriaUploadCard';
import { fetchGaleriaAdmin } from './galeria/galeriaApi';

interface AvisoGaleria {
  variant: 'error' | 'success';
  title?: string;
  message: string;
}

export function GaleriaSection() {
  const [imagenes, setImagenes] = useState<GaleriaImagenAdminItem[]>([]);
  const [totalActivas, setTotalActivas] = useState(0);
  const [maxFotosGaleria, setMaxFotosGaleria] = useState(10);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<AvisoGaleria | null>(null);

  const cargarGaleria = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      const data = await fetchGaleriaAdmin(signal);
      if (signal?.aborted) return;
      setImagenes(data.imagenes);
      setTotalActivas(data.total_activas);
      setMaxFotosGaleria(data.max_fotos_galeria);
    } catch (err) {
      if (signal?.aborted) return;
      setAviso({
        variant: 'error',
        title: 'No se pudo cargar la galería',
        message:
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al consultar las imágenes del local.',
      });
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarGaleria(controller.signal);
    return () => controller.abort();
  }, [cargarGaleria]);

  const handleErrorSubida = useCallback((mensaje: string) => {
    setAviso({
      variant: 'error',
      title: 'No se pudo subir la foto',
      message: mensaje,
    });
  }, []);

  function handleImagenSubida(res: {
    imagen: GaleriaImagenAdminItem;
    total_activas: number;
    max_fotos_galeria: number;
  }) {
    setImagenes((prev) => [...prev, res.imagen]);
    setTotalActivas(res.total_activas);
    setMaxFotosGaleria(res.max_fotos_galeria);
    setAviso({
      variant: 'success',
      message: `Foto subida correctamente (${res.total_activas} / ${res.max_fotos_galeria} utilizadas).`,
    });
  }

  return (
    <div className="space-y-5">
      <StatusNotice
        variant={aviso?.variant ?? 'error'}
        title={aviso?.title}
        message={aviso?.message ?? null}
        onClose={() => setAviso(null)}
      />

      <GaleriaUploadCard
        totalActivas={totalActivas}
        maxFotosGaleria={maxFotosGaleria}
        onImagenSubida={handleImagenSubida}
        onError={handleErrorSubida}
      />

      {cargando ? (
        <section className="ui-card p-8 text-center shadow-sm">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Cargando fotos de la galería...
          </p>
        </section>
      ) : imagenes.length === 0 ? (
        <section className="ui-card p-8 text-center shadow-sm">
          <h3 className="text-base font-bold">
            Todavía no hay fotos cargadas en la galería
          </h3>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Subí tu primera imagen desde el formulario superior para mostrar tus
            trabajos.
          </p>
        </section>
      ) : (
        <section className="ui-card space-y-4 p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">Fotos cargadas actualmente</h3>
            <span
              className="text-xs font-semibold"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {imagenes.length} {imagenes.length === 1 ? 'imagen' : 'imágenes'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {imagenes.map((img, idx) => (
              <article
                key={img.id}
                className="overflow-hidden rounded-xl border"
                style={{
                  backgroundColor: 'var(--color-brand-bg)',
                  borderColor: 'var(--color-brand-border)',
                }}
              >
                <div className="relative aspect-[4/5] w-full">
                  <img
                    src={img.url_publica}
                    alt={
                      img.descripcion?.trim() ||
                      `Foto de galería ${idx + 1}`
                    }
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className="absolute top-2 left-2 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold"
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--color-brand-surface) 88%, transparent)',
                      borderColor: 'var(--color-brand-border)',
                    }}
                  >
                    #{img.orden}
                  </span>
                </div>

                {img.descripcion?.trim() && (
                  <p className="truncate px-2.5 py-2 text-xs font-medium">
                    {img.descripcion.trim()}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
