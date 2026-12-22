import { useState } from 'react'

import { cn } from '#/lib/utils/cn'
import { formatBpsPercent } from '#/modules/executive/lib/format'
import type { MarginReport } from '#/modules/executive/types/profitability'
import { formatCents } from '#/modules/pricing/lib/money'
import {
  Panel,
  PlainTable,
  ShareCell,
  numericCell,
  shareHeader,
} from '#/modules/reports/components/owner/owner-panel'
import { TextLink } from '#/modules/reports/components/report-buttons'
import { Segmented } from '#/modules/reports/components/segmented'
import { shareBps } from '#/modules/reports/lib/owner-view'

type View = 'warehouse' | 'supplier' | 'product'

const views: Array<{ value: View; label: string; heading: string }> = [
  { value: 'warehouse', label: 'Por almacén', heading: 'Almacén' },
  { value: 'supplier', label: 'Por proveedor', heading: 'Proveedor' },
  {
    value: 'product',
    label: 'Por producto',
    heading: 'Producto, de mayor a menor utilidad',
  },
]

const firstProducts = 8
const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

type BreakdownRow = {
  key: string
  name: string
  note: string
  revenueCents: number
  marginCents: number
  marginBps: number | null
}

function rowsOf(margin: MarginReport, view: View): Array<BreakdownRow> {
  if (view === 'product') {
    return [...margin.byProduct]
      .sort((a, b) => b.marginCents - a.marginCents)
      .map((row) => ({ ...row, note: `${row.sku} · ${row.units} ${row.unit}` }))
  }
  const rows = view === 'warehouse' ? margin.byWarehouse : margin.bySupplier
  return [...rows]
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .map((row) => ({
      ...row,
      note:
        view === 'warehouse'
          ? plural(row.orders, 'ticket', 'tickets')
          : plural(row.units, 'unidad vendida', 'unidades vendidas'),
    }))
}

/** Where the sales of the period came from, one table at a time. */
export function SalesBreakdown({ margin }: { margin: MarginReport }) {
  const [picked, setPicked] = useState<View | null>(null)
  const [showAll, setShowAll] = useState(false)
  // A single warehouse or supplier row only repeats the total.
  const available = views.filter(
    (item) => item.value === 'product' || rowsOf(margin, item.value).length > 1,
  )
  const view =
    available.find((item) => item.value === picked)?.value ?? available[0].value
  const all = rowsOf(margin, view)
  const rows =
    view === 'product' && !showAll ? all.slice(0, firstProducts) : all
  const heading = views.find((item) => item.value === view)?.heading
  return (
    <Panel className="min-w-0 px-4 py-5 md:px-[22px]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-[650] text-ink-figure">
          {available.length > 1 ? 'Desglose' : 'Productos'}
        </h3>
        {available.length > 1 && (
          <Segmented
            label="Desglose de ventas"
            value={view}
            options={available}
            onChange={setPicked}
          />
        )}
      </div>
      <PlainTable>
        <thead>
          <tr>
            <th>{heading}</th>
            <th className={numericCell}>Ventas</th>
            <th className={shareHeader}>Parte de las ventas</th>
            <th className={numericCell}>Utilidad</th>
            <th className={numericCell}>Margen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const share = shareBps(
              row.revenueCents,
              margin.summary.revenueCents,
            )
            return (
              <tr key={row.key}>
                <td>
                  {row.name}
                  <small className="block text-xs text-muted-foreground">
                    {row.note}
                  </small>
                </td>
                <td className={numericCell}>{formatCents(row.revenueCents)}</td>
                <ShareCell shareBps={share} />
                <td
                  className={cn(
                    numericCell,
                    row.marginCents < 0 && 'text-destructive',
                  )}
                >
                  {formatCents(row.marginCents)}
                </td>
                <td className={numericCell}>
                  {formatBpsPercent(row.marginBps)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </PlainTable>
      {view === 'product' && all.length > firstProducts && (
        <TextLink className="mt-2.5" onClick={() => setShowAll(!showAll)}>
          {showAll
            ? `Ver solo los primeros ${firstProducts}`
            : `Ver los ${all.length} productos`}
        </TextLink>
      )}
    </Panel>
  )
}
