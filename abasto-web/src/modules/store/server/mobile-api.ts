/**
 * Plumbing of the mobile API (`/api/mobile/v1/*`): JSON responses, mapping of
 * `AppError` codes to HTTP statuses, CORS for the Expo web dev origin and the
 * customer lookup. Route files stay thin and call `mobileHandler`.
 */
import type { z } from 'zod'
import { isInvalidTextRepresentation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { genericErrorMessage } from '#/lib/boundary'
import type { AppErrorCode } from '#/lib/errors'
import { requireCustomer } from '#/modules/store/services/store-access'
import type { StoreCustomer } from '#/modules/store/services/store-access'
import { requireRider } from '#/modules/riders/services/rider-access'
import type { SignedRider } from '#/modules/riders/services/rider-access'

const devOrigin = 'http://localhost:8081'

const statusOf: Record<AppErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  invalid: 422,
  rate_limited: 429,
}

const isProduction = () => process.env.NODE_ENV === 'production'

/** CORS headers: only the Expo web dev origin, never in production. */
export function corsHeaders(request: Request): Record<string, string> {
  if (isProduction() || request.headers.get('origin') !== devOrigin) return {}
  return {
    'access-control-allow-origin': devOrigin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    vary: 'origin',
  }
}

export function jsonResponse(
  request: Request,
  body: unknown,
  status = 200,
): Response {
  return Response.json(body, { status, headers: corsHeaders(request) })
}

function errorResponse(request: Request, error: unknown): Response {
  if (error instanceof AppError) {
    return jsonResponse(
      request,
      { error: { code: error.code, message: error.message } },
      statusOf[error.code],
    )
  }
  if (isInvalidTextRepresentation(error)) {
    return jsonResponse(
      request,
      {
        error: {
          code: 'invalid',
          message: 'Revisa los datos e intenta de nuevo.',
        },
      },
      422,
    )
  }
  console.error('Unexpected mobile API error', error)
  return jsonResponse(
    request,
    { error: { code: 'unexpected', message: genericErrorMessage } },
    500,
  )
}

/** Parses untrusted input with a contract; failures become 422 AppErrors. */
export function parseWith<TSchema extends z.ZodType>(
  schema: TSchema,
  data: unknown,
): z.output<TSchema> {
  const parsed = schema.safeParse(data)
  if (parsed.success) return parsed.data
  throw new AppError('invalid', 'Revisa los datos e intenta de nuevo.')
}

/** Reads a JSON body; a missing or malformed one is a 422. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw new AppError('invalid', 'Revisa los datos e intenta de nuevo.')
  }
}

type HandlerContext = { customer: StoreCustomer; request: Request }

/**
 * Wraps an endpoint body: signed-in customer (unless `public`), contract
 * output as JSON, and errors mapped to `{ error: { code, message } }`.
 */
export function mobileHandler<T>(
  run: (context: HandlerContext) => Promise<T>,
  options?: { public?: false },
): (request: Request) => Promise<Response>
export function mobileHandler<T>(
  run: (context: { request: Request }) => Promise<T>,
  options: { public: true },
): (request: Request) => Promise<Response>
export function mobileHandler<T>(
  run: (context: HandlerContext) => Promise<T>,
  options: { public?: boolean } = {},
) {
  return async (request: Request): Promise<Response> => {
    try {
      const customer = options.public
        ? (undefined as unknown as StoreCustomer)
        : await requireCustomer(request.headers)
      return jsonResponse(request, await run({ customer, request }))
    } catch (error) {
      return errorResponse(request, error)
    }
  }
}

/** Preflight answer for the dev origin; empty 204 for any other origin. */
export const preflight = (request: Request): Response =>
  new Response(null, { status: 204, headers: corsHeaders(request) })

/**
 * Like `mobileHandler` for the rider endpoints: the session must belong to an
 * active rider (customers and staff get 401), so each side rejects the other.
 */
export function riderHandler<T>(
  run: (context: { rider: SignedRider; request: Request }) => Promise<T>,
) {
  return async (request: Request): Promise<Response> => {
    try {
      const rider = await requireRider(request.headers)
      return jsonResponse(request, await run({ rider, request }))
    } catch (error) {
      return errorResponse(request, error)
    }
  }
}
