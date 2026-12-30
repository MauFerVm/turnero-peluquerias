import {
  MAX_BYTES_IMAGEN_GALERIA,
  MIMES_IMAGEN_GALERIA_PERMITIDOS,
} from '../../shared/schemas/galeria';

export type FormatoSalidaCompresion = 'image/jpeg' | 'image/webp';

export interface OpcionesCompresionImagen {
  /** Formato de salida comprimido (por defecto `'image/jpeg'`). */
  formato?: FormatoSalidaCompresion;
  /** Lado mayor máximo en píxeles (por defecto `1400`, acotado a `1280–1600`). */
  maxLadoPx?: number;
  /** Calidad inicial de codificación entre `0.1` y `1` (por defecto `0.82`). */
  calidad?: number;
}

export interface ResultadoCompresionImagen {
  archivo: File;
  ancho: number;
  alto: number;
  bytesOriginales: number;
  bytesComprimidos: number;
  mimeType: string;
}

const MIN_LADO_PERMITIDO_PX = 1280;
const MAX_LADO_PERMITIDO_PX = 1600;
const DEFAULT_MAX_LADO_PX = 1400;
const DEFAULT_CALIDAD = 0.82;

export function acotarMaxLadoGaleriaPx(valor?: number): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return DEFAULT_MAX_LADO_PX;
  }
  return Math.min(
    MAX_LADO_PERMITIDO_PX,
    Math.max(MIN_LADO_PERMITIDO_PX, Math.round(valor)),
  );
}

/**
 * Calcula las dimensiones finales manteniendo la proporción original y
 * sin agrandar nunca imágenes cuyo lado mayor ya sea `<= maxLadoPx`.
 */
export function calcularDimensionesProporcionales(
  anchoOriginal: number,
  altoOriginal: number,
  maxLadoPx?: number,
): { ancho: number; alto: number } {
  const limite = acotarMaxLadoGaleriaPx(maxLadoPx);
  const w = Math.max(1, Math.round(anchoOriginal));
  const h = Math.max(1, Math.round(altoOriginal));
  const ladoMayor = Math.max(w, h);

  if (ladoMayor <= limite) {
    return { ancho: w, alto: h };
  }

  const escala = limite / ladoMayor;
  return {
    ancho: Math.max(1, Math.round(w * escala)),
    alto: Math.max(1, Math.round(h * escala)),
  };
}

export function renombrarArchivoSegunMime(
  nombreOriginal: string,
  mimeType: string,
): string {
  const limpio = nombreOriginal.trim();
  const baseSinExt = limpio.replace(/\.[^./\\]+$/, '').trim() || 'foto-galeria';
  const ext =
    mimeType === 'image/webp'
      ? 'webp'
      : mimeType === 'image/png'
        ? 'png'
        : 'jpg';
  return `${baseSinExt}.${ext}`;
}

export function formatearTamanoBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return `${Math.max(0, Math.round(bytes))} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

interface FuenteImagenDecodificada {
  fuente: CanvasImageSource;
  anchoOriginal: number;
  altoOriginal: number;
  liberar: () => void;
}

async function decodificarConHtmlImage(
  archivo: File,
): Promise<FuenteImagenDecodificada> {
  const objectUrl = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const elemento = new Image();
      elemento.onload = () => resolve(elemento);
      elemento.onerror = () =>
        reject(new Error('No se pudo leer el archivo como una imagen válida.'));
      elemento.src = objectUrl;
    });

    return {
      fuente: img,
      anchoOriginal: img.naturalWidth || img.width,
      altoOriginal: img.naturalHeight || img.height,
      liberar: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function decodificarImagenRespetandoExif(
  archivo: File,
): Promise<FuenteImagenDecodificada> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(archivo, {
        imageOrientation: 'from-image',
      });
      return {
        fuente: bitmap,
        anchoOriginal: bitmap.width,
        altoOriginal: bitmap.height,
        liberar: () => bitmap.close(),
      };
    } catch {
      try {
        const bitmapSinOpts = await createImageBitmap(archivo);
        return {
          fuente: bitmapSinOpts,
          anchoOriginal: bitmapSinOpts.width,
          altoOriginal: bitmapSinOpts.height,
          liberar: () => bitmapSinOpts.close(),
        };
      } catch {
        // Fallback a HTMLImageElement
      }
    }
  }

  return decodificarConHtmlImage(archivo);
}

function exportarCanvasABlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  calidad: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo comprimir la imagen en el navegador.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      calidad,
    );
  });
}

/**
 * Redimensiona proporcionalmente (máx. 1280–1600 px, sin agrandar imágenes chicas)
 * respetando orientación EXIF y comprime a JPG o WebP en el navegador antes de subir.
 */
export async function comprimirImagenParaGaleria(
  archivoOriginal: File,
  opciones: OpcionesCompresionImagen = {},
): Promise<ResultadoCompresionImagen> {
  if (archivoOriginal.size === 0) {
    throw new Error('El archivo seleccionado está vacío.');
  }

  const mimeEntrada = archivoOriginal.type.trim().toLowerCase();
  if (
    mimeEntrada &&
    !(MIMES_IMAGEN_GALERIA_PERMITIDOS as readonly string[]).includes(mimeEntrada)
  ) {
    throw new Error('Seleccioná una imagen en formato JPG, WebP o PNG.');
  }

  const formatoSolicitado: FormatoSalidaCompresion =
    opciones.formato ?? 'image/jpeg';
  const calidadBase = Math.min(
    1,
    Math.max(0.1, opciones.calidad ?? DEFAULT_CALIDAD),
  );

  const decodificada = await decodificarImagenRespetandoExif(archivoOriginal);
  try {
    const { ancho, alto } = calcularDimensionesProporcionales(
      decodificada.anchoOriginal,
      decodificada.altoOriginal,
      opciones.maxLadoPx,
    );

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('El navegador no pudo inicializar el lienzo 2D.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Evita fondo negro al convertir PNG/WebP con transparencia hacia JPEG
    if (formatoSolicitado === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ancho, alto);
    }

    ctx.drawImage(decodificada.fuente, 0, 0, ancho, alto);

    let blob = await exportarCanvasABlob(canvas, formatoSolicitado, calidadBase);
    let mimeFinal: string = blob.type || formatoSolicitado;

    // Si el navegador no soporta codificar WebP y cayó a PNG, re-exportamos a JPEG
    if (formatoSolicitado === 'image/webp' && mimeFinal !== 'image/webp') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(decodificada.fuente, 0, 0, ancho, alto);
      blob = await exportarCanvasABlob(canvas, 'image/jpeg', calidadBase);
      mimeFinal = 'image/jpeg';
    }

    if (blob.size > MAX_BYTES_IMAGEN_GALERIA) {
      blob = await exportarCanvasABlob(
        canvas,
        mimeFinal,
        Math.max(0.55, calidadBase * 0.78),
      );
    }

    if (blob.size > MAX_BYTES_IMAGEN_GALERIA) {
      throw new Error(
        'Incluso tras comprimirla, la imagen supera el límite permitido de 2 MB.',
      );
    }

    const nuevoNombre = renombrarArchivoSegunMime(
      archivoOriginal.name,
      mimeFinal,
    );
    const archivoComprimido = new File([blob], nuevoNombre, {
      type: mimeFinal,
      lastModified: Date.now(),
    });

    return {
      archivo: archivoComprimido,
      ancho,
      alto,
      bytesOriginales: archivoOriginal.size,
      bytesComprimidos: archivoComprimido.size,
      mimeType: mimeFinal,
    };
  } finally {
    decodificada.liberar();
  }
}
