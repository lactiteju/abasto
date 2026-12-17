import { createServerFn } from '@tanstack/react-start'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { z } from 'zod'

import { parseInput } from '#/lib/boundary'
import { AppError } from '#/lib/errors'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import { resolveActiveWarehouse } from '#/modules/warehouses/services/active-warehouse'

const COOKIE = 'abasto_almacen'
const ONE_YEAR = 60 * 60 * 24 * 365

const writeCookie = (id: string) =>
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

const activeInput = z.object({ requested: z.string().min(1).optional() })

/** Warehouses for the topbar selector and the one that is active now. */
export const activeWarehouseFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { requested } = parseInput(activeInput, data)
      const request = warehouseRequest(requested)
      const { warehouses, selected } = await resolveActiveWarehouse(
        actor,
        requested,
        request.cookieId,
      )
      request.remember(selected?.id)
      return {
        warehouses: warehouses.map(({ id, name, isDefault }) => ({
          id,
          name,
          isDefault,
        })),
        selectedId: selected?.id ?? null,
        canSetDefault: can(actor, 'warehouses.manage'),
      }
    }),
  )

const chooseInput = z.object({ warehouseId: z.string().min(1) })

/** Stores the warehouse chosen in the topbar selector. */
export const chooseWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(chooseInput, data)
      if (!can(actor, 'warehouse.operate', warehouseId)) {
        throw new AppError('forbidden', 'No puedes usar ese almacén.')
      }
      writeCookie(warehouseId)
      return { warehouseId }
    }),
  )
