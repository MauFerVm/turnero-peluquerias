import type {
  ActualizarNegocioInput,
  NegocioConfigAdminItem,
} from '../../../../shared/schemas/negocio';

interface NegocioAdminResponse {
  ok: boolean;
  negocio?: NegocioConfigAdminItem;
  error?: string;
}

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function obtenerNegocioAdminApi(
  signal?: AbortSignal,
): Promise<NegocioConfigAdminItem> {
  const response = await fetch('/api/admin/negocio', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data = (await response.json()) as NegocioAdminResponse;
  if (!response.ok || !data.ok || !data.negocio) {
    throw new Error(data.error ?? `Error HTTP ${response.status}`);
  }

  return data.negocio;
}

export async function actualizarNegocioAdminApi(
  payload: ActualizarNegocioInput,
): Promise<ApiCallResult<NegocioConfigAdminItem>> {
  try {
    const response = await fetch('/api/admin/negocio', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as NegocioAdminResponse;
    if (!response.ok || !data.ok || !data.negocio) {
      return {
        ok: false,
        error: data.error ?? 'No se pudieron guardar los datos del local.',
      };
    }

    return { ok: true, data: data.negocio };
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con el servidor. Intentá nuevamente.',
    };
  }
}
