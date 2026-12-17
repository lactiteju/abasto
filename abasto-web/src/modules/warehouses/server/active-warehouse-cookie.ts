import { getCookie, setCookie } from '@tanstack/react-start/server'

// Server-only: imported by server-fn handlers, never by route or component code.
const COOKIE = 'abasto_almacen'
const ONE_YEAR = 60 * 60 * 24 * 365

export const writeCookie = (id: string) =>
  setCookie(COOKIE, id, {
    path: '/',
    maxAge: ONE_YEAR,
    sameSite: 'lax',
    httpOnly: true,
  })

const tryWriteCookie = (id: string) => {
  try {
    writeCookie(id)
  } catch {
    // No response in scope.
  }
}

/** The warehouse id the topbar selector stored, if any. Call inside a server fn. */
export function readActiveWarehouseCookie(): string | null {
  try {
    return getCookie(COOKIE) ?? null
  } catch {
    // No request in scope (services called directly, e.g. in tests).
    return null
  }
}

/**
 * Server-fn side of `?almacen=`: the cookie to resolve with, plus `remember`
 * to store the URL choice (when it was valid) as the new active warehouse.
 */
export function warehouseRequest(requestedId?: string) {
  const cookieId = readActiveWarehouseCookie()
  return {
    cookieId,
    remember(selectedId?: string | null) {
      if (requestedId && selectedId === requestedId && requestedId !== cookieId)
        tryWriteCookie(requestedId)
    },
  }
}

