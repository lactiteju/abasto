import { apiErrorSchema, type errorCodes } from '@abasto/store-contracts';
import { Platform } from 'react-native';
import { API_URL } from '@/config/env';
import { authClient } from '@/lib/auth-client';

export type ApiErrorCode = (typeof errorCodes)[number] | 'network' | 'invalid_response';

/** Typed failure of an API call: the server's `{ error }` or a transport problem. */
export class ApiRequestError extends Error {
  constructor(public code: ApiErrorCode, message: string, public status = 0) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export const isUnauthorized = (error: unknown) => error instanceof ApiRequestError && error.code === 'unauthorized';

export const errorMessage = (error: unknown, fallback = 'Algo salió mal. Intenta de nuevo.') =>
  error instanceof ApiRequestError ? error.message : fallback;

/** Anything with a zod-style `safeParse` (the contracts' schemas): keeps this client independent of the zod copy in use. */
type Contract<T> = { safeParse(data: unknown): { success: true; data: T } | { success: false } };

type RequestOptions = { method?: 'GET' | 'POST' | 'DELETE'; query?: Record<string, string>; body?: unknown };

/** One `fetch` to `/api/mobile/v1/<path>` with the session cookie; the response is parsed with its contract. */
export async function apiRequest<T>(path: string, schema: Contract<T>, { method = 'GET', query, body }: RequestOptions = {}): Promise<T> {
  const url = new URL(`${API_URL}/api/mobile/v1/${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const headers: Record<string, string> = { accept: 'application/json' };
  // FormData sets its own multipart content type (with the boundary).
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['content-type'] = 'application/json';
  // Native has no cookie jar: the better-auth expo client keeps the cookie in secure storage.
  if (Platform.OS !== 'web') {
    const cookie = await authClient.getCookie();
    if (cookie) headers.cookie = cookie;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      credentials: Platform.OS === 'web' ? 'include' : 'omit',
    });
  } catch {
    throw new ApiRequestError('network', 'No hay conexión con el servidor. Revisa tu internet.');
  }

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    if (parsed.success) throw new ApiRequestError(parsed.data.error.code, parsed.data.error.message, response.status);
    throw new ApiRequestError('unexpected', 'Algo salió mal. Intenta de nuevo.', response.status);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiRequestError('invalid_response', 'La respuesta del servidor no es válida.', response.status);
  return parsed.data;
}
