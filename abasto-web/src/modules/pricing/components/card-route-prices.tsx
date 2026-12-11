import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { TextInput } from '#/modules/catalog/forms/form-field'
import { formatCents } from '#/modules/pricing/lib/money'
import {
  pendingRoutePrices,
  routeDisplay,
} from '#/modules/pricing/lib/price-table'
import type { ProductGroup } from '#/modules/pricing/lib/price-table'

type CardRoutePricesProps = {
  group: ProductGroup
  warehouseName: string
  /** Owner only: shows an input per presentation and a save button. */
  onSave?: (
    prices: Array<{
      presentationId: string
      priceCents: number
      channel: 'route'
    }>,
  ) => Promise<string | null>
}

/** Rider-route price of each presentation under the standard price; the owner edits it in place. */
export function CardRoutePrices({
  group,
  warehouseName,
  onSave,
}: CardRoutePricesProps) {
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const shown = routeDisplay(group.rows)
  const dirty = Object.values(edits).some((text) => text.trim())

  async function save() {
    if (!onSave) return
    const { prices, errors } = pendingRoutePrices(group.rows, edits)
    const first = Object.values(errors)[0]
    if (first) return setError(first)
    if (!prices.length) return setEdits({})
    setSaving(true)
    const failure = await onSave(prices)
    setSaving(false)
    setError(failure)
    if (!failure) setEdits({})
  }

  return (
    <div className="mt-3 border-t border-[#f4f1ed] pt-3">
      <span>Precio a reparto en {warehouseName}</span>
      <ul className="mt-[7px] space-y-1">
        {group.rows.map((row) => {
          const item = shown.get(row.presentationId)
          return (
            <li
              key={row.presentationId}
              className="flex items-baseline justify-between gap-2"
            >
              <span className="min-w-0 truncate text-[#513f45]">
                {row.presentationName}
              </span>
              <span className="flex items-baseline gap-2">
                {item?.cents == null ? (
                  <span className="text-[#ae9fa4]">Sin precio</span>
                ) : (
                  <strong className="text-base font-bold text-[#4d2b6a]">
                    {formatCents(item.cents)}
                  </strong>
                )}
                {item?.sameAsCounter && item.cents != null && (
                  <span className="text-xs text-[#89747b]">
                    igual que mostrador
                  </span>
                )}
                {onSave && (
                  <TextInput
                    aria-label={`Nuevo precio a reparto de ${row.presentationName}`}
                    inputMode="decimal"
                    placeholder="Nuevo"
                    className="min-h-[32px] w-[88px] py-1 text-right"
                    value={edits[row.presentationId] ?? ''}
                    onChange={(event) =>
                      setEdits((current) => ({
                        ...current,
                        [row.presentationId]: event.target.value,
                      }))
                    }
                  />
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-1 text-xs text-[#b42318]">
          {error}
        </p>
      )}
      {onSave && (
        <Button
          type="button"
          size="sm"
          className="mt-2"
          disabled={!dirty || saving}
          onClick={() => void save()}
        >
          Guardar precio a reparto
        </Button>
      )}
    </div>
  )
}
