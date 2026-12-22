import type {
  ActualizarServicioInput,
  CrearServicioInput,
  ServicioItem,
} from '../../../../shared/schemas/servicios';

interface ListarServiciosResponse {
  ok: boolean;
  servicios?: ServicioItem[];
  error?: string;
}

interface MutarServicioResponse {
  ok: boolean;
  servicio?: ServicioItem;
  vinculado_automaticamente?: boolean;
  mensaje?: string;
  error?: string;
}

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function listarServiciosApi(
  signal?: AbortSignal,
): Promise<ServicioItem[]> {
  const response = await fetch('/api/admin/servicios', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data = (await response.json()) as ListarServiciosResponse;
  if (!response.ok || !data.ok || !data.servicios) {
    throw new Error(data.error ?? `Error HTTP ${response.status}`);
  }

  return data.servicios;
}

export async function crearServicioApi(
  payload: CrearServicioInput,
): Promise<
  ApiCallResult<{
    servicio: ServicioItem;
    vinculadoAutomaticamente: boolean;
  }>
> {
  try {
    const response = await fetch('/api/admin/servicios', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as MutarServicioResponse;
    if (!response.ok || !data.ok || !data.servicio) {
      return {
        ok: false,
        error: data.error ?? 'No se pudo crear el servicio.',
      };
    }

    return {
      ok: true,
      data: {
        servicio: data.servicio,
        vinculadoAutomaticamente: Boolean(data.vinculado_automaticamente),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intentá nuevamente.',
    };
  }
}

export async function actualizarServicioApi(
  servicioId: string,
  payload: ActualizarServicioInput,
  fallbackError = 'No se pudo actualizar el servicio.',
  networkError = 'No se pudo conectar con el servidor. Intentá nuevamente.',
): Promise<ApiCallResult<ServicioItem>> {
  try {
    const response = await fetch(`/api/admin/servicios/${servicioId}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as MutarServicioResponse;
    if (!response.ok || !data.ok || !data.servicio) {
      return {
        ok: false,
        error: data.error ?? fallbackError,
      };
    }

    return { ok: true, data: data.servicio };
  } catch {
    return {
      ok: false,
      error: networkError,
    };
  }
}

export async function eliminarServicioApi(
  servicioId: string,
): Promise<ApiCallResult<true>> {
  try {
    const response = await fetch(`/api/admin/servicios/${servicioId}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });

    const data = (await response.json()) as MutarServicioResponse;
    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? 'No se pudo eliminar el servicio.',
      };
    }

    return { ok: true, data: true };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al eliminar el servicio.',
    };
  }
}
