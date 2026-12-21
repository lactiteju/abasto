import { parseSignedPesos } from '#/modules/pricing/lib/money'

/** One ring as typed in the editor: km and pesos as text. */
export type RingDraft = { maxKm: string; fee: string }

export type WarehouseDeliveryDraft = {
  latitude: string
  longitude: string
  rings: Array<RingDraft>
}

export type DeliveryPayload =
  | {
      ok: true
      value: {
        latitude: number | null
        longitude: number | null
        rings: Array<{ maxKm: number; feeCents: number }>
      }
    }
  | { ok: false; message: string }

const fail = (message: string): DeliveryPayload => ({ ok: false, message })

/** Turns the editor's text fields into the payload the server validates again. */
export function toDeliveryPayload(draft: WarehouseDeliveryDraft): DeliveryPayload {
  const lat = draft.latitude.trim()
  const lng = draft.longitude.trim()
  if (Boolean(lat) !== Boolean(lng)) {
    return fail('Escribe la latitud y la longitud del almacén.')
  }
  const latitude = lat ? Number(lat) : null
  const longitude = lng ? Number(lng) : null
  if (
    (latitude !== null && !Number.isFinite(latitude)) ||
    (longitude !== null && !Number.isFinite(longitude))
  ) {
    return fail('Las coordenadas del almacén no son válidas.')
  }
  const rings: Array<{ maxKm: number; feeCents: number }> = []
  for (const ring of draft.rings) {
    const maxKm = Number(ring.maxKm.trim())
    if (!ring.maxKm.trim() || !Number.isFinite(maxKm) || maxKm <= 0) {
      return fail('Escribe la distancia en km de cada zona (mayor que 0).')
    }
    const fee = parseSignedPesos(ring.fee.trim() || '0')
    if (!fee.ok || fee.value < 0) {
      return fail('Escribe la tarifa de cada zona en pesos, por ejemplo 25.00.')
    }
    rings.push({ maxKm, feeCents: fee.value })
  }
  return { ok: true, value: { latitude, longitude, rings } }
}

export const draftOf = (warehouse: {
  latitude: number | null
  longitude: number | null
  rings: ReadonlyArray<{ maxKm: number; feeCents: number }>
}): WarehouseDeliveryDraft => ({
  latitude: warehouse.latitude === null ? '' : String(warehouse.latitude),
  longitude: warehouse.longitude === null ? '' : String(warehouse.longitude),
  rings: warehouse.rings.map((ring) => ({
    maxKm: String(ring.maxKm),
    fee: (ring.feeCents / 100).toFixed(2),
  })),
})
