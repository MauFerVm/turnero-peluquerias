export interface ApiEnvelopeBase {
  ok: boolean;
  error?: string;
}

export type ApiCallResult<T, TRaw = unknown> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status?: number; raw?: TRaw };

const DEFAULT_FALLBACK_ERROR = 'No se pudo completar la operación.';
const DEFAULT_NETWORK_ERROR =
  'No se pudo conectar con el servidor. Intentá nuevamente.';

async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function apiGet<TResponse extends ApiEnvelopeBase, TData>(
  url: string,
  options: {
    signal?: AbortSignal;
    extract: (res: TResponse) => TData | undefined;
    fallbackError?: string;
  },
): Promise<TData> {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });

  const payload = await parseJsonSafe<TResponse>(response);
  const extracted = payload?.ok ? options.extract(payload) : undefined;

  if (!response.ok || !payload?.ok || extracted === undefined) {
    throw new Error(
      payload?.error ?? options.fallbackError ?? `Error HTTP ${response.status}`,
    );
  }

  return extracted;
}

export async function apiMutate<TResponse extends ApiEnvelopeBase, TData>(
  url: string,
  options: {
    method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    extract: (res: TResponse) => TData | undefined;
    fallbackError?: string;
    networkError?: string;
  },
): Promise<ApiCallResult<TData, TResponse>> {
  const fallbackError = options.fallbackError ?? DEFAULT_FALLBACK_ERROR;
  const networkError = options.networkError ?? DEFAULT_NETWORK_ERROR;

  const headers: Record<string, string> = { Accept: 'application/json' };
  let requestBody: BodyInit | undefined;

  if (options.body instanceof FormData) {
    requestBody = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(options.body);
  }

  try {
    const response = await fetch(url, {
      method: options.method,
      credentials: 'same-origin',
      headers,
      body: requestBody,
    });

    const payload = await parseJsonSafe<TResponse>(response);
    const extracted = payload?.ok ? options.extract(payload) : undefined;

    if (!response.ok || !payload?.ok || extracted === undefined) {
      return {
        ok: false,
        status: response.status,
        error: payload?.error ?? fallbackError,
        raw: payload ?? undefined,
      };
    }

    return { ok: true, status: response.status, data: extracted };
  } catch {
    return { ok: false, error: networkError };
  }
}
