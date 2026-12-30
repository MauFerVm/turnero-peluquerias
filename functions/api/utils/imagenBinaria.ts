import {
  MAX_BYTES_IMAGEN_GALERIA,
  type MimeImagenGaleria,
  MIMES_IMAGEN_GALERIA_PERMITIDOS,
} from '../../../shared/schemas/galeria';

export type ExtensionImagenGaleria = 'jpg' | 'webp' | 'png';

export function esMimeImagenGaleriaPermitido(
  mime: string,
): mime is MimeImagenGaleria {
  return (MIMES_IMAGEN_GALERIA_PERMITIDOS as readonly string[]).includes(mime);
}

export function extensionDeMimeGaleria(
  mime: MimeImagenGaleria,
): ExtensionImagenGaleria {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/png':
      return 'png';
  }
}

/**
 * Inspecciona los encabezados binarios reales (`magic bytes`) con `Uint8Array`
 * (100 % compatible con Cloudflare Workers / Web APIs, sin `Buffer` de Node.js):
 * - JPEG: `FF D8 FF`
 * - PNG: `89 50 4E 47 0D 0A 1A 0A`
 * - WebP: `52 49 46 46` (`RIFF`) en offset 0 y `57 45 42 50` (`WEBP`) en offset 8
 */
export function detectarMimePorMagicBytes(
  bytes: Uint8Array,
): MimeImagenGaleria | null {
  // JPEG: FF D8 FF
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" (0..3) + 4 bytes de tamaño + "WEBP" (8..11)
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export type ResultadoValidacionBinariaImagen =
  | {
      ok: true;
      mimeReal: MimeImagenGaleria;
      extension: ExtensionImagenGaleria;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Valida tamaño (`> 0` y `<= 2 MB`), tipo MIME declarado y firma binaria real (`magic bytes`),
 * rechazando archivos vacíos, excedidos o falsificados/renombrados.
 */
export function validarArchivoImagenGaleria(params: {
  bytes: Uint8Array;
  mimeDeclarado: string;
}): ResultadoValidacionBinariaImagen {
  const { bytes, mimeDeclarado } = params;

  if (bytes.byteLength === 0) {
    return {
      ok: false,
      error: 'El archivo de imagen está vacío.',
    };
  }

  if (bytes.byteLength > MAX_BYTES_IMAGEN_GALERIA) {
    return {
      ok: false,
      error: 'La imagen supera el tamaño máximo permitido de 2 MB.',
    };
  }

  const mimeLimpio = mimeDeclarado.trim().toLowerCase();
  if (!esMimeImagenGaleriaPermitido(mimeLimpio)) {
    return {
      ok: false,
      error:
        'Formato de archivo no permitido. Solo se aceptan imágenes JPG, WebP o PNG.',
    };
  }

  const mimeReal = detectarMimePorMagicBytes(bytes);
  if (!mimeReal) {
    return {
      ok: false,
      error:
        'El contenido del archivo no corresponde a una imagen JPG, WebP o PNG válida.',
    };
  }

  return {
    ok: true,
    mimeReal,
    extension: extensionDeMimeGaleria(mimeReal),
  };
}
