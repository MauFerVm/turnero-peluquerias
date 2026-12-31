import { useCallback, useEffect, useState } from 'react';
import type { GaleriaImagenAdminItem } from '../../../shared/schemas/galeria';
import { StatusNotice } from '../../components/StatusNotice';
import { GaleriaItemCard } from './galeria/GaleriaItemCard';
import { GaleriaUploadCard } from './galeria/GaleriaUploadCard';
import {
  editarDescripcionGaleriaApi,
  eliminarImagenGaleriaApi,
  fetchGaleriaAdmin,
  reordenarGaleriaApi,
} from './galeria/galeriaApi';

interface AvisoGaleria {
  variant: 'error' | 'success';
  title?: string;
  message: string;
  seq: number;
}

export function GaleriaSection() {
  const [imagenes, setImagenes] = useState<GaleriaImagenAdminItem[]>([]);
  const [totalActivas, setTotalActivas] = useState(0);
  const [maxFotosGaleria, setMaxFotosGaleria] = useState(10);
  const [cargando, setCargando] = useState(true);
  const [reordenando, setReordenando] = useState(false);
  const [procesandoImagenId, setProcesandoImagenId] = useState<string | null>(
    null,
  );
  const [aviso, setAviso] = useState<AvisoGaleria | null>(null);

  const dispararAviso = useCallback(
    (variant: 'error' | 'success', message: string, title?: string) => {
      setAviso((prev) => ({
        variant,
        title,
        message,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [],
  );

  const cargarGaleria = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setCargando(true);
        setAviso(null);
        const data = await fetchGaleriaAdmin(signal);
        if (signal?.aborted) return;
        setImagenes(data.imagenes);
        setTotalActivas(data.total_activas);
        setMaxFotosGaleria(data.max_fotos_galeria);
      } catch (err) {
        if (signal?.aborted) return;
        dispararAviso(
          'error',
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al consultar las imágenes del local.',
          'No se pudo cargar la galería',
        );
      } finally {
        if (!signal?.aborted) {
          setCargando(false);
        }
      }
    },
    [dispararAviso],
  );

  useEffect(() => {
    const controller = new AbortController();
    void cargarGaleria(controller.signal);
    return () => controller.abort();
  }, [cargarGaleria]);

  const handleErrorSubida = useCallback(
    (mensaje: string) => {
      dispararAviso('error', mensaje, 'No se pudo subir la foto');
    },
    [dispararAviso],
  );

  const handleLimpiarAviso = useCallback(() => {
    setAviso(null);
  }, []);

  function handleImagenSubida(res: {
    imagen: GaleriaImagenAdminItem;
    total_activas: number;
    max_fotos_galeria: number;
  }) {
    setImagenes((prev) => [...prev, res.imagen]);
    setTotalActivas(res.total_activas);
    setMaxFotosGaleria(res.max_fotos_galeria);
    dispararAviso(
      'success',
      `Foto subida correctamente (${res.total_activas} / ${res.max_fotos_galeria} utilizadas).`,
    );
  }

  async function handleMoverImagen(indiceActual: number, direccion: -1 | 1) {
    const indiceDestino = indiceActual + direccion;
    if (
      reordenando ||
      procesandoImagenId !== null ||
      indiceDestino < 0 ||
      indiceDestino >= imagenes.length
    ) {
      return;
    }

    const copia = [...imagenes];
    const [movida] = copia.splice(indiceActual, 1);
    if (!movida) return;
    copia.splice(indiceDestino, 0, movida);

    const ordenIds = copia.map((item) => item.id);
    setReordenando(true);
    setAviso(null);

    const res = await reordenarGaleriaApi(ordenIds);
    setReordenando(false);

    if (!res.ok) {
      dispararAviso('error', res.error, 'No se pudo reordenar la galería');
      return;
    }

    setImagenes(res.data);
    dispararAviso('success', 'Orden de la galería actualizado.');
  }

  async function handleGuardarDescripcion(
    imagenId: string,
    nuevaDescripcion: string | null,
  ): Promise<boolean> {
    setProcesandoImagenId(imagenId);
    setAviso(null);

    const res = await editarDescripcionGaleriaApi(imagenId, nuevaDescripcion);
    setProcesandoImagenId(null);

    if (!res.ok) {
      dispararAviso('error', res.error, 'No se pudo guardar la descripción');
      return false;
    }

    setImagenes((prev) =>
      prev.map((img) => (img.id === imagenId ? res.data : img)),
    );
    dispararAviso(
      'success',
      nuevaDescripcion
        ? 'Descripción actualizada.'
        : 'Descripción eliminada de la foto.',
    );
    return true;
  }

  async function handleEliminarImagen(imagenId: string): Promise<boolean> {
    setProcesandoImagenId(imagenId);
    setAviso(null);

    const res = await eliminarImagenGaleriaApi(imagenId);
    setProcesandoImagenId(null);

    if (!res.ok) {
      dispararAviso('error', res.error, 'No se pudo eliminar la foto');
      return false;
    }

    setImagenes((prev) => prev.filter((img) => img.id !== imagenId));
    setTotalActivas(res.data.total_activas);
    setMaxFotosGaleria(res.data.max_fotos_galeria);
    dispararAviso(
      'success',
      `Foto eliminada (${res.data.total_activas} / ${res.data.max_fotos_galeria} utilizadas).`,
    );
    return true;
  }

  const bloqueadoGlobal = reordenando || procesandoImagenId !== null;

  return (
    <div className="space-y-5">
      <StatusNotice
        variant={aviso?.variant ?? 'error'}
        title={aviso?.title}
        message={aviso?.message ?? null}
        triggerKey={aviso?.seq}
        onClose={handleLimpiarAviso}
      />

      <GaleriaUploadCard
        totalActivas={totalActivas}
        maxFotosGaleria={maxFotosGaleria}
        onImagenSubida={handleImagenSubida}
        onError={handleErrorSubida}
        onLimpiarAviso={handleLimpiarAviso}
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
            trabajos en la página principal.
          </p>
        </section>
      ) : (
        <section className="ui-card space-y-4 p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">
                Fotos activas en el carrusel público
              </h3>
              <p
                className="text-xs"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Usá ↑ y ↓ para definir el orden en que aparecen en la portada
                del local.
              </p>
            </div>
            <span
              className="text-xs font-semibold"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {reordenando
                ? 'Guardando orden...'
                : `${imagenes.length} ${imagenes.length === 1 ? 'imagen' : 'imágenes'}`}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {imagenes.map((img, idx) => (
              <GaleriaItemCard
                key={img.id}
                imagen={img}
                posicion={idx + 1}
                esPrimera={idx === 0}
                esUltima={idx === imagenes.length - 1}
                bloqueadoGlobal={bloqueadoGlobal}
                procesandoEsta={procesandoImagenId === img.id}
                onMover={(dir) => void handleMoverImagen(idx, dir)}
                onGuardarDescripcion={handleGuardarDescripcion}
                onEliminar={handleEliminarImagen}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
