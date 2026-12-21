/**
 * DEV ONLY. Not imported by app code.
 * Usage: bun src/modules/deliveries/scripts/advance-delivery-day.ts [Warehouse]
 *
 * Orders are delivered the day after they are placed (or two days after past
 * the cutoff), and the rider app only shows runs of today. To try the whole
 * flow today, this moves the plans and the open delivery orders (Pendiente /
 * En camino) of later days to today, as if the night had passed. Without a
 * warehouse name it applies to all of them. When today already has a plan of
 * the warehouse, the runs are merged into it by rider (the path of a merged
 * run is not recomputed). Safe to rerun; moves nothing when nothing is later.
 */
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import { db } from '#/db'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { warehouses } from '#/modules/warehouses/db/schema'

export type AdvanceResult = { plans: number; orders: number }

/** Moves the later plans and open delivery orders of one warehouse to today. */
export async function advanceDeliveryDay(
  warehouseId: string,
): Promise<AdvanceResult> {
  const today = businessDate()
  return db.transaction(async (tx) => {
    const result: AdvanceResult = { plans: 0, orders: 0 }
    const later = await tx
      .select()
      .from(deliveryPlans)
      .where(
        and(
          eq(deliveryPlans.warehouseId, warehouseId),
          gt(deliveryPlans.deliveryDate, today),
        ),
      )
      .orderBy(asc(deliveryPlans.deliveryDate))
    for (const plan of later) {
      const current = (
        await tx
          .select()
          .from(deliveryPlans)
          .where(
            and(
              eq(deliveryPlans.warehouseId, warehouseId),
              eq(deliveryPlans.deliveryDate, today),
            ),
          )
      ).at(0)
      if (!current) {
        await tx
          .update(deliveryPlans)
          .set({ deliveryDate: today, updatedAt: new Date() })
          .where(eq(deliveryPlans.id, plan.id))
      } else {
        const runs = await tx
          .select()
          .from(deliveryPlanRuns)
          .where(eq(deliveryPlanRuns.planId, plan.id))
        for (const run of runs) {
          const target = (
            await tx
              .select()
              .from(deliveryPlanRuns)
              .where(
                and(
                  eq(deliveryPlanRuns.planId, current.id),
                  eq(deliveryPlanRuns.riderId, run.riderId),
                ),
              )
          ).at(0)
          if (!target) {
            await tx
              .update(deliveryPlanRuns)
              .set({ planId: current.id })
              .where(eq(deliveryPlanRuns.id, run.id))
            continue
          }
          const [{ next }] = await tx
            .select({
              next: sql<number>`coalesce(max(${deliveryPlanStops.position}), -1) + 1`,
            })
            .from(deliveryPlanStops)
            .where(eq(deliveryPlanStops.runId, target.id))
          const stops = await tx
            .select({ id: deliveryPlanStops.id })
            .from(deliveryPlanStops)
            .where(eq(deliveryPlanStops.runId, run.id))
            .orderBy(asc(deliveryPlanStops.position))
          for (const [index, stop] of stops.entries()) {
            await tx
              .update(deliveryPlanStops)
              .set({ runId: target.id, position: Number(next) + index })
              .where(eq(deliveryPlanStops.id, stop.id))
          }
          await tx
            .delete(deliveryPlanRuns)
            .where(eq(deliveryPlanRuns.id, run.id))
        }
        await tx.delete(deliveryPlans).where(eq(deliveryPlans.id, plan.id))
      }
      result.plans += 1
    }
    const moved = await tx
      .update(orderDeliveries)
      .set({ deliveryDate: today })
      .where(
        and(
          eq(orderDeliveries.warehouseId, warehouseId),
          gt(orderDeliveries.deliveryDate, today),
          inArray(orderDeliveries.status, ['Pendiente', 'En camino']),
        ),
      )
      .returning({ id: orderDeliveries.orderId })
    result.orders = moved.length
    return result
  })
}

if (import.meta.main) {
  const name = process.argv[2]
  const targets = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(name ? eq(warehouses.name, name) : undefined)
  if (!targets.length) {
    console.error(
      name ? `No existe el almacén «${name}».` : 'No hay almacenes.',
    )
    process.exit(1)
  }
  for (const target of targets) {
    const moved = await advanceDeliveryDay(target.id)
    console.log(
      `${target.name}: ${moved.plans} plan(es) y ${moved.orders} pedido(s) movidos a hoy (${businessDate()}).`,
    )
  }
  process.exit(0)
}
