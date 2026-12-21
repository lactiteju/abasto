import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  incidentsListInput,
  resolveIncidentInput,
} from '#/modules/incidents/lib/incident-inputs'
import type { IncidentRow } from '#/modules/incidents/lib/incident-inputs'
import {
  listWarehouseIncidents,
  resolveIncident,
} from '#/modules/incidents/services/incidents'

/** Incidents of a warehouse; empty for anyone who does not operate it. */
export const incidentsFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor): Promise<Array<IncidentRow>> => {
      const { warehouseId } = parseInput(incidentsListInput, data)
      if (!can(actor, 'warehouse.operate', warehouseId)) return []
      const rows = await listWarehouseIncidents(actor, warehouseId)
      return rows.map(({ orderId, lineId, ...row }) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        resolvedAt: row.resolvedAt?.toISOString() ?? null,
      }))
    }),
  )

export const resolveIncidentFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { id, ...input } = parseInput(resolveIncidentInput, data)
      await resolveIncident(actor, id, input)
      return { id }
    }),
  )
