import { z } from 'zod';

export const GALERIA_STORAGE_BUCKET = 'galeria-negocios';

/** Tamaño máximo permitido por imagen subida al backend: 2 MB exactos. */
export const MAX_BYTES_IMAGEN_GALERIA = 2 * 1024 * 1024;

export const MIMES_IMAGEN_GALERIA_PERMITIDOS = [
  'image/jpeg',
  'image/webp',
  'image/png',
] as const;

export type MimeImagenGaleria =
  (typeof MIMES_IMAGEN_GALERIA_PERMITIDOS)[number];

/** Respeta `galeria_imagenes.descripcion VARCHAR(150)` del esquema SQL real. */
export const MAX_LARGO_DESCRIPCION_GALERIA = 150;

export const descripcionImagenGaleriaSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') {
      return null;
    }
    const limpio = val.trim();
    return limpio.length > 0 ? limpio : null;
  })
  .refine(
    (val) => val === null || val.length <= MAX_LARGO_DESCRIPCION_GALERIA,
    {
      message: `La descripción no puede superar los ${MAX_LARGO_DESCRIPCION_GALERIA} caracteres.`,
    },
  );

export interface GaleriaImagenAdminItem {
  id: string;
  url_publica: string;
  ruta_storage: string;
  descripcion: string | null;
  orden: number;
  creado_el: string;
}

export interface GaleriaAdminListadoData {
  imagenes: GaleriaImagenAdminItem[];
  total_activas: number;
  max_fotos_galeria: number;
}
