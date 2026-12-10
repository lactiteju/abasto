import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import {
  listWarehousePrices,
  readRoutePrices,
} from '#/modules/pricing/services/price-reads'
import { setPrices } from '#/modules/pricing/services/prices'
import { assignRider } from '#/modules/riders/services/assignments'
import { receive, setupRiders } from '#/modules/riders/services/testing'

beforeEach(() => resetDatabase(db))

const route = async (fx: Awaited<ReturnType<typeof setupRiders>>) =>
  new Map(
    (await readRoutePrices(db, fx.a.id)).map((r) => [r.presentationId, r]),
  )

describe('route prices', () => {
  test('without route prices the counter price applies', async () => {
    const fx = await setupRiders()
    const prices = await route(fx)
    expect(prices.get(fx.pieceId)).toMatchObject({
      priceCents: 1000,
      origin: 'own',
    })
    expect(prices.get(fx.boxId)!.priceCents).toBe(
      (await listWarehousePrices(fx.owner, fx.a.id)).find(
        (r) => r.presentationId === fx.boxId,
      )!.priceCents,
    )
  })

  test('a route box price prorates the piece; a route piece price wins; counter is unchanged', async () => {
    const fx = await setupRiders()
    await setPrices(fx.owner, {
      warehouseId: fx.a.id,
      prices: [
        { presentationId: fx.boxId, priceCents: 9600, channel: 'route' },
      ],
    })
    let prices = await route(fx)
    expect(prices.get(fx.boxId)).toMatchObject({
      priceCents: 9600,
      origin: 'own',
    })
    expect(prices.get(fx.pieceId)).toMatchObject({
      priceCents: 800,
      origin: 'none',
    })
    const counter = await listWarehousePrices(fx.owner, fx.a.id)
    expect(counter.find((r) => r.presentationId === fx.pieceId)).toMatchObject({
      priceCents: 1000,
      routeCents: null,
    })
    expect(counter.find((r) => r.presentationId === fx.boxId)!.routeCents).toBe(
      9600,
    )
    await setPrices(fx.owner, {
      warehouseId: fx.a.id,
      prices: [
        { presentationId: fx.pieceId, priceCents: 850, channel: 'route' },
      ],
    })
    prices = await route(fx)
    expect(prices.get(fx.pieceId)).toMatchObject({
      priceCents: 850,
      origin: 'own',
    })
  })

  test('the assignment freezes route prices', async () => {
    const fx = await setupRiders()
    await receive(fx, { productId: fx.milkBox.id, quantity: 300 })
    await setPrices(fx.owner, {
      warehouseId: fx.a.id,
      prices: [
        { presentationId: fx.boxId, priceCents: 9600, channel: 'route' },
        { presentationId: fx.pieceId, priceCents: 850, channel: 'route' },
      ],
    })
    const detail = await assignRider(fx.staffA, {
      riderId: fx.rider.id,
      lines: [{ productId: fx.milkBox.id, boxes: 1, units: 0 }],
    })
    // The fixture sells by the piece by default: its route price is frozen.
    expect(detail.lines[0].allocations[0]).toMatchObject({
      priceCents: 850,
      priceFactor: 1,
    })
  })
})
