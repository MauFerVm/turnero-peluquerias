import type {
  GaleriaAdminListadoData,
  GaleriaImagenAdminItem,
} from '../../../../shared/schemas/galeria';
import {
  type ApiCallResult,
  type ApiEnvelopeBase,
  apiGet,
  apiMutate,
} from '../../../lib/apiClient';

interface ObtenerGaleriaAdminResponse extends ApiEnvelopeBase {
  imagenes?: GaleriaImagenAdminItem[];
  total_activas?: number;
  max_fotos_galeria?: number;
}

export interface SubirImagenGaleriaResponse extends ApiEnvelopeBase {
  imagen?: GaleriaImagenAdminItem;
  total_activas?: number;
  max_fotos_galeria?: number;
  codigo?: 'CUPO_GALERIA_ALCANZADO';
}

export async function fetchGaleriaAdmin(
  signal?: AbortSignal,
): Promise<GaleriaAdminListadoData> {
  return apiGet<ObtenerGaleriaAdminResponse, GaleriaAdminListadoData>(
    '/api/admin/galeria',
    {
      signal,
      extract: (res) =>
        Array.isArray(res.imagenes) &&
        typeof res.total_activas === 'number' &&
        typeof res.max_fotos_galeria === 'number'
          ? {
              imagenes: res.imagenes,
              total_activas: res.total_activas,
              max_fotos_galeria: res.max_fotos_galeria,
            }
          : undefined,
      fallbackError: 'No se pudo cargar la galería del local.',
    },
  );
}

export async function subirImagenGaleriaApi(params: {
  archivo: File;
  descripcion?: string;
}): Promise<
  ApiCallResult<
    {
      imagen: GaleriaImagenAdminItem;
      total_activas: number;
      max_fotos_galeria: number;
    },
    SubirImagenGaleriaResponse
  >
> {
  const formData = new FormData();
  formData.append('archivo', params.archivo);

  const descripcionLimpia = params.descripcion?.trim() ?? '';
  if (descripcionLimpia.length > 0) {
    formData.append('descripcion', descripcionLimpia);
  }

  return apiMutate<
    SubirImagenGaleriaResponse,
    {
      imagen: GaleriaImagenAdminItem;
      total_activas: number;
      max_fotos_galeria: number;
    }
  >('/api/admin/galeria', {
    method: 'POST',
    body: formData,
    extract: (res) =>
      res.imagen &&
      typeof res.total_activas === 'number' &&
      typeof res.max_fotos_galeria === 'number'
        ? {
            imagen: res.imagen,
            total_activas: res.total_activas,
            max_fotos_galeria: res.max_fotos_galeria,
          }
        : undefined,
    fallbackError: 'No se pudo subir la foto a la galería.',
  });
}
