import { z } from 'zod'

import { ROUTE_COLOR_VALUES } from '#/modules/routes/lib/route-colors'

const id = z.string().min(1)
const color = z.enum(ROUTE_COLOR_VALUES)

export const warehouseRoutesInput = z.object({
  warehouseId: id,
  includeArchived: z.boolean().optional(),
})

export const warehouseLocationInput = z.object({
  warehouseId: id,
  latitude: z.number(),
  longitude: z.number(),
})

export const routeIdInput = z.object({ routeId: id })

export const createRouteInput = z.object({
  warehouseId: id,
  name: z.string(),
  color: color.optional(),
  defaultRiderId: id.nullable().optional(),
})

export const updateRouteInput = z.object({
  routeId: id,
  name: z.string().optional(),
  color: color.optional(),
  defaultRiderId: id.nullable().optional(),
})

export const setRouteActiveInput = z.object({
  routeId: id,
  active: z.boolean(),
})

export const savePointsInput = z.object({
  routeId: id,
  points: z.array(
    z.object({
      latitude: z.number(),
      longitude: z.number(),
      label: z.string().optional(),
    }),
  ),
})
