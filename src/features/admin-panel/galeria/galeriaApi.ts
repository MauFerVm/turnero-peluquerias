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

interface EditarDescripcionGaleriaResponse extends ApiEnvelopeBase {
  imagen?: GaleriaImagenAdminItem;
}

interface ReordenarGaleriaResponse extends ApiEnvelopeBase {
  imagenes?: GaleriaImagenAdminItem[];
}

interface EliminarImagenGaleriaResponse extends ApiEnvelopeBase {
  eliminada_id?: string;
  eliminado_storage?: boolean;
  total_activas?: number;
  max_fotos_galeria?: number;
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

export async function editarDescripcionGaleriaApi(
  imagenId: string,
  descripcion: string | null,
): Promise<ApiCallResult<GaleriaImagenAdminItem>> {
  return apiMutate<EditarDescripcionGaleriaResponse, GaleriaImagenAdminItem>(
    `/api/admin/galeria/${encodeURIComponent(imagenId)}`,
    {
      method: 'PATCH',
      body: { descripcion },
      extract: (res) => res.imagen,
      fallbackError: 'No se pudo guardar la descripción de la foto.',
    },
  );
}

export async function reordenarGaleriaApi(
  ordenIds: readonly string[],
): Promise<ApiCallResult<GaleriaImagenAdminItem[]>> {
  return apiMutate<ReordenarGaleriaResponse, GaleriaImagenAdminItem[]>(
    '/api/admin/galeria/orden',
    {
      method: 'PATCH',
      body: { orden_ids: ordenIds },
      extract: (res) => res.imagenes,
      fallbackError: 'No se pudo actualizar el orden de la galería.',
    },
  );
}

export async function eliminarImagenGaleriaApi(imagenId: string): Promise<
  ApiCallResult<{
    eliminada_id: string;
    eliminado_storage: boolean;
    total_activas: number;
    max_fotos_galeria: number;
  }>
> {
  return apiMutate<
    EliminarImagenGaleriaResponse,
    {
      eliminada_id: string;
      eliminado_storage: boolean;
      total_activas: number;
      max_fotos_galeria: number;
    }
  >(`/api/admin/galeria/${encodeURIComponent(imagenId)}`, {
    method: 'DELETE',
    extract: (res) =>
      res.eliminada_id &&
      typeof res.total_activas === 'number' &&
      typeof res.max_fotos_galeria === 'number'
        ? {
            eliminada_id: res.eliminada_id,
            eliminado_storage: Boolean(res.eliminado_storage),
            total_activas: res.total_activas,
            max_fotos_galeria: res.max_fotos_galeria,
          }
        : undefined,
    fallbackError: 'No se pudo eliminar la foto seleccionada.',
  });
}
