import type {
  ActualizarMiembroEquipoInput,
  AsignarServiciosMiembroInput,
  CrearPeluqueroInput,
  MiembroEquipoItem,
} from '../../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../../shared/schemas/servicios';

interface ObtenerEquipoResponse {
  ok: boolean;
  miembros?: MiembroEquipoItem[];
  servicios_catalogo?: ServicioItem[];
  error?: string;
}

interface MutarMiembroResponse {
  ok: boolean;
  miembro?: MiembroEquipoItem;
  mensaje?: string;
  error?: string;
}

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function obtenerEquipoYCatalogoApi(
  signal?: AbortSignal,
): Promise<{
  miembros: MiembroEquipoItem[];
  servicios_catalogo: ServicioItem[];
}> {
  const response = await fetch('/api/admin/equipo', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data = (await response.json()) as ObtenerEquipoResponse;
  if (!response.ok || !data.ok || !data.miembros || !data.servicios_catalogo) {
    throw new Error(data.error ?? `Error HTTP ${response.status}`);
  }

  return {
    miembros: data.miembros,
    servicios_catalogo: data.servicios_catalogo,
  };
}

export async function crearPeluqueroApi(
  payload: CrearPeluqueroInput,
): Promise<ApiCallResult<MiembroEquipoItem>> {
  try {
    const response = await fetch('/api/admin/equipo', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as MutarMiembroResponse;
    if (!response.ok || !data.ok || !data.miembro) {
      return {
        ok: false,
        error: data.error ?? 'No se pudo dar de alta al peluquero.',
      };
    }

    return { ok: true, data: data.miembro };
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intentá nuevamente.',
    };
  }
}

export async function actualizarMiembroEquipoApi(
  miembroId: string,
  payload: ActualizarMiembroEquipoInput,
  fallbackError = 'No se pudieron actualizar los datos.',
  networkError = 'No se pudo conectar con el servidor. Intentá nuevamente.',
): Promise<ApiCallResult<MiembroEquipoItem>> {
  try {
    const response = await fetch(`/api/admin/equipo/${miembroId}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as MutarMiembroResponse;
    if (!response.ok || !data.ok || !data.miembro) {
      return {
        ok: false,
        error: data.error ?? fallbackError,
      };
    }

    return { ok: true, data: data.miembro };
  } catch {
    return {
      ok: false,
      error: networkError,
    };
  }
}

export async function guardarEspecialidadesMiembroApi(
  miembroId: string,
  payload: AsignarServiciosMiembroInput,
): Promise<ApiCallResult<MiembroEquipoItem>> {
  try {
    const response = await fetch(`/api/admin/equipo/${miembroId}/servicios`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as MutarMiembroResponse;
    if (!response.ok || !data.ok || !data.miembro) {
      return {
        ok: false,
        error: data.error ?? 'No se pudieron guardar los servicios asignados.',
      };
    }

    return { ok: true, data: data.miembro };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al guardar las especialidades.',
    };
  }
}

export async function eliminarMiembroEquipoApi(
  miembroId: string,
): Promise<ApiCallResult<true>> {
  try {
    const response = await fetch(`/api/admin/equipo/${miembroId}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });

    const data = (await response.json()) as MutarMiembroResponse;
    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? 'No se pudo eliminar al integrante.',
      };
    }

    return { ok: true, data: true };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al eliminar al integrante.',
    };
  }
}
