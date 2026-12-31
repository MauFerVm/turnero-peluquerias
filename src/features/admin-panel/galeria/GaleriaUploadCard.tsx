import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import {
  type GaleriaImagenAdminItem,
  MAX_LARGO_DESCRIPCION_GALERIA,
} from '../../../../shared/schemas/galeria';
import {
  comprimirImagenParaGaleria,
  type FormatoSalidaCompresion,
  formatearTamanoBytes,
  type ResultadoCompresionImagen,
} from '../../../lib/compresionImagen';
import { subirImagenGaleriaApi } from './galeriaApi';

export interface GaleriaUploadCardProps {
  totalActivas: number;
  maxFotosGaleria: number;
  onImagenSubida: (res: {
    imagen: GaleriaImagenAdminItem;
    total_activas: number;
    max_fotos_galeria: number;
  }) => void;
  onError: (mensaje: string) => void;
  onLimpiarAviso?: () => void;
}

export function GaleriaUploadCard({
  totalActivas,
  maxFotosGaleria,
  onImagenSubida,
  onError,
  onLimpiarAviso,
}: GaleriaUploadCardProps) {
  const inputFileRef = useRef<HTMLInputElement | null>(null);

  const [archivoOrigen, setArchivoOrigen] = useState<File | null>(null);
  const [formatoSalida, setFormatoSalida] =
    useState<FormatoSalidaCompresion>('image/jpeg');
  const [comprimida, setComprimida] =
    useState<ResultadoCompresionImagen | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [descripcion, setDescripcion] = useState('');

  const [comprimiendo, setComprimiendo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  const cupoAlcanzado = totalActivas >= maxFotosGaleria;
  const porcentajeCupo =
    maxFotosGaleria > 0
      ? Math.min(100, Math.round((totalActivas / maxFotosGaleria) * 100))
      : 100;

  // Ejecuta la compresión en navegador cada vez que cambia el archivo origen o el formato elegido
  useEffect(() => {
    if (!archivoOrigen) {
      setComprimida(null);
      return;
    }

    let cancelado = false;
    setComprimiendo(true);

    comprimirImagenParaGaleria(archivoOrigen, {
      formato: formatoSalida,
      maxLadoPx: 1400,
      calidad: 0.82,
    })
      .then((resultado) => {
        if (cancelado) return;
        setComprimida(resultado);
      })
      .catch((err) => {
        if (cancelado) return;
        setArchivoOrigen(null);
        setComprimida(null);
        if (inputFileRef.current) {
          inputFileRef.current.value = '';
        }
        onError(
          err instanceof Error
            ? err.message
            : 'No se pudo procesar la imagen seleccionada.',
        );
      })
      .finally(() => {
        if (!cancelado) {
          setComprimiendo(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [archivoOrigen, formatoSalida, onError]);

  // Administra la URL temporal de vista previa liberando memoria al cambiar o desmontar
  useEffect(() => {
    if (!comprimida) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(comprimida.archivo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [comprimida]);

  function limpiarSeleccion() {
    onLimpiarAviso?.();
    setArchivoOrigen(null);
    setComprimida(null);
    setDescripcion('');
    if (inputFileRef.current) {
      inputFileRef.current.value = '';
    }
  }

  function handleSeleccionarArchivo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    onLimpiarAviso?.();
    setArchivoOrigen(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comprimida || cupoAlcanzado || subiendo || comprimiendo) {
      return;
    }

    onLimpiarAviso?.();
    setSubiendo(true);
    const res = await subirImagenGaleriaApi({
      archivo: comprimida.archivo,
      descripcion,
    });
    setSubiendo(false);

    if (!res.ok) {
      onError(res.error);
      return;
    }

    limpiarSeleccion();
    onImagenSubida(res.data);
  }

  const ahorroPct =
    comprimida && comprimida.bytesOriginales > comprimida.bytesComprimidos
      ? Math.round(
          (1 - comprimida.bytesComprimidos / comprimida.bytesOriginales) * 100,
        )
      : null;

  return (
    <section className="ui-card space-y-4 p-4 shadow-sm sm:p-6">
      {/* Cabecera y contador de cupo */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Subir nueva foto de trabajo</h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            La imagen se redimensiona y optimiza automáticamente en tu
            dispositivo antes de subirse.
          </p>
        </div>

        <span
          className="inline-flex items-center rounded-full border px-3 py-1 font-mono text-xs font-bold"
          style={
            cupoAlcanzado
              ? {
                  backgroundColor: 'var(--status-warning-bg)',
                  borderColor: 'var(--status-warning-border)',
                  color: 'var(--status-warning-text)',
                }
              : {
                  backgroundColor: 'var(--color-brand-bg)',
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }
          }
        >
          Cupo: {totalActivas} / {maxFotosGaleria}
        </span>
      </div>

      {/* Barra visual de cupo */}
      <div
        className="h-2 w-full overflow-hidden rounded-full border"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${porcentajeCupo}%`,
            backgroundColor: cupoAlcanzado
              ? 'var(--status-warning-text)'
              : 'var(--color-brand-accent)',
          }}
        />
      </div>

      {cupoAlcanzado ? (
        <div className="ui-alert-warning text-xs font-medium">
          Alcanzaste el tope de {maxFotosGaleria} fotos activas habilitadas para
          este local. Eliminá alguna foto cargada abajo para liberar lugar y
          subir otra.
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="galeria-archivo-input" className="ui-label mb-1.5">
              Seleccionar foto (JPG, WebP o PNG)
            </label>
            <input
              ref={inputFileRef}
              id="galeria-archivo-input"
              type="file"
              accept="image/jpeg,image/webp,image/png"
              disabled={cupoAlcanzado || subiendo || comprimiendo}
              onChange={handleSeleccionarArchivo}
              className="ui-input cursor-pointer py-2 text-xs file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:px-3 file:py-1 file:text-xs file:font-semibold"
            />
          </div>

          <div>
            <span className="ui-label mb-1.5">Formato optimizado</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { mime: 'image/jpeg', etiqueta: 'JPG' },
                  { mime: 'image/webp', etiqueta: 'WebP' },
                ] as const
              ).map((op) => {
                const activo = formatoSalida === op.mime;
                return (
                  <button
                    key={op.mime}
                    type="button"
                    disabled={cupoAlcanzado || subiendo || comprimiendo}
                    aria-pressed={activo}
                    onClick={() => setFormatoSalida(op.mime)}
                    className={
                      activo
                        ? 'ui-btn-primary py-2 text-xs'
                        : 'ui-btn-secondary py-2 text-xs'
                    }
                  >
                    {op.etiqueta}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="galeria-descripcion-input" className="ui-label mb-0">
              Descripción breve (opcional)
            </label>
            <span
              className="font-mono text-[11px]"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {descripcion.length}/{MAX_LARGO_DESCRIPCION_GALERIA}
            </span>
          </div>
          <input
            id="galeria-descripcion-input"
            type="text"
            maxLength={MAX_LARGO_DESCRIPCION_GALERIA}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            disabled={cupoAlcanzado || subiendo}
            placeholder="Ej. Balayage cálido, degradé medio o perfilado clásico"
            className="ui-input"
          />
        </div>

        {comprimiendo && (
          <div
            className="rounded-xl border p-3.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            Optimizando dimensiones y peso de la imagen...
          </div>
        )}

        {comprimida && previewUrl && !comprimiendo && (
          <div
            className="flex flex-col gap-3.5 rounded-xl border p-3.5 sm:flex-row sm:items-center"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <img
              src={previewUrl}
              alt="Vista previa optimizada"
              className="h-28 w-24 shrink-0 rounded-lg border object-cover"
              style={{ borderColor: 'var(--color-brand-border)' }}
            />

            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-xs font-bold">
                {comprimida.archivo.name}
              </p>
              <p className="font-mono text-xs font-semibold">
                {formatearTamanoBytes(comprimida.bytesOriginales)} →{' '}
                <span style={{ color: 'var(--status-success-text)' }}>
                  {formatearTamanoBytes(comprimida.bytesComprimidos)}
                  {ahorroPct !== null ? ` (-${ahorroPct}%)` : ''}
                </span>
              </p>
              <p
                className="text-xs"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Resolución final: {comprimida.ancho}×{comprimida.alto} px ·{' '}
                {comprimida.mimeType === 'image/webp' ? 'WebP' : 'JPG'}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {(archivoOrigen || descripcion.length > 0) && (
            <button
              type="button"
              disabled={subiendo || comprimiendo}
              onClick={limpiarSeleccion}
              className="ui-btn-secondary text-xs sm:text-sm"
            >
              Descartar
            </button>
          )}

          <button
            type="submit"
            disabled={!comprimida || comprimiendo || subiendo}
            className="ui-btn-primary text-xs sm:text-sm"
          >
            {subiendo ? 'Subiendo foto...' : 'Subir foto'}
          </button>
        </div>
        </form>
      )}
    </section>
  );
}
