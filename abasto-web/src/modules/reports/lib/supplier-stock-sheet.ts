/**
 * Table models of the supplier entries and the inventory at cost, shared by the
 * Excel and PDF exports. Pure: no document libraries.
 */
import { longRangeLabel } from '#/modules/reports/lib/period'
import type {
  InventoryAtCost,
  SupplierEntries,
} from '#/modules/reports/types/supplier-stock'

/** "2026-11-02" as "02/11/2026". */
const slashed = (day: string) => day.split('-').reverse().join('/')
const dashed = (day: string) => day.split('-').reverse().join('-')
const dayLabel = (day: string) => longRangeLabel({ from: day, to: day })

/** RGB of a transfer column: its header and the tint of its cells. */
export const transferGreen = '2E7D32'
export const transferTint = 'E8F5E9'

export const supplierEntriesSheetName = 'Entradas de proveedor'
export const inventoryAtCostSheetName = 'Inventario a costo'
export const noSupplierEntries =
  'No hay entradas ni inventario con estos filtros.'
export const noInventory = 'No hay inventario con estos filtros.'
export const entriesTotalLabel = 'Total de cajas'

export const supplierEntriesTitle = (report: SupplierEntries) =>
  `${supplierEntriesSheetName} · ${longRangeLabel(report.range)}`

/** The warehouse only tells columns apart when there are several. */
export const severalWarehouses = (report: SupplierEntries) =>
  new Set(report.deliveries.map(({ warehouse }) => warehouse)).size > 1

/** Header of the entries table; a delivery column has one line per datum. */
export const supplierEntriesHead = (report: SupplierEntries) => {
  const several = severalWarehouses(report)
  return [
    'SKU',
    'PRODUCTO',
    'PIEZAS POR CAJA',
    `INVENTARIO AL ${slashed(report.openingDay)}`,
    ...report.deliveries.map(({ day, label, warehouse }) =>
      [slashed(day), label, several && warehouse].filter(Boolean).join('\n'),
    ),
    'TOTAL DE ENTRADAS',
  ]
}

export const inventoryAtCostTitle = (report: InventoryAtCost) =>
  `Inventario a costo de proveedor · ${report.warehouse ?? 'Todos los almacenes'} · ${dayLabel(report.day)}`

export const inventoryAtCostHead = [
  'SKU',
  'PRODUCTO',
  'PRECIO DE COMPRA POR CAJA',
  'DISPONIBLE EN CAJAS',
  'DISPONIBLE $',
] as const

/** Label and value lines under the table: orders, other warehouses and totals. */
export function summaryLines(report: InventoryAtCost) {
  const orders = report.pendingOrders.map(
    ({ code, warehouse, expectedOn, valueCents }) => ({
      label: `Pedido ${code} · ${warehouse}${expectedOn ? ` · para el ${dayLabel(expectedOn)}` : ''}`,
      valueCents,
      strong: false,
    }),
  )
  const warehouses = report.otherWarehouses.map(({ name, valueCents }) => ({
    label: `Valor del inventario de ${name}`,
    valueCents,
    strong: false,
  }))
  const lines = [...orders, ...warehouses]
  // Without a warehouse the lines already repeat the table: no subtotal.
  const subtotal =
    report.warehouse !== null && lines.length
      ? [
          {
            label: 'Total',
            valueCents: lines.reduce((sum, line) => sum + line.valueCents, 0),
            strong: true,
          },
        ]
      : []
  return [
    ...lines,
    ...subtotal,
    {
      label: report.pendingOrders.length
        ? 'Valor total del inventario (con pedidos)'
        : 'Valor total del inventario',
      valueCents: report.grandTotalCents,
      strong: true,
    },
  ]
}

/** "entradas-proveedor 01-11-2026 al 30-11-2026.<ext>". */
export const supplierEntriesFilename = (
  { range: { from, to } }: SupplierEntries,
  extension: 'xlsx' | 'pdf',
) => {
  const days = from === to ? dashed(to) : `${dashed(from)} al ${dashed(to)}`
  return `entradas-proveedor ${days}.${extension}`
}

/** "inventario-a-costo 30-11-2026.<ext>". */
export const inventoryAtCostFilename = (
  { day }: InventoryAtCost,
  extension: 'xlsx' | 'pdf',
) => `inventario-a-costo ${dashed(day)}.${extension}`
