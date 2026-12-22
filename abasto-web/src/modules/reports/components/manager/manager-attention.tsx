import { formatCents } from '#/modules/pricing/lib/money'
import { AttentionCard } from '#/modules/reports/components/attention-card'
import { plural } from '#/modules/reports/components/plural'
import { shortDay } from '#/modules/reports/lib/owner-series'
import type { StockAlerts } from '#/modules/reports/types/reports'

const sumValue = (lots: StockAlerts['expired']) =>
  lots.reduce((sum, lot) => sum + lot.valueCents, 0)

/** What needs attention in the manager's warehouse, today. */
export function ManagerAttention({
  stock,
  warehouseId,
}: {
  stock: StockAlerts
  warehouseId: string
}) {
  const { expired, expiring, lowStock, expiringDays } = stock
  const next = expiring.reduce<string | undefined>(
    (first, lot) => (!first || lot.expiresOn < first ? lot.expiresOn : first),
    undefined,
  )
  const [firstLow] = lowStock
  const items = [
    expired.length > 0 && {
      key: 'expired',
      urgent: true,
      title: `${plural(expired.length, 'lote vencido', 'lotes vencidos')} con existencia`,
      note: `${formatCents(sumValue(expired))} a costo · retíralos de la venta`,
    },
    expiring.length > 0 && {
      key: 'expiring',
      urgent: false,
      title: `${plural(expiring.length, 'lote caduca', 'lotes caducan')} en ${expiringDays} días`,
      note: `${formatCents(sumValue(expiring))} a costo${next ? ` · el más próximo, ${shortDay(next)}` : ''}`,
    },
    lowStock.length > 0 && {
      key: 'low',
      urgent: false,
      title: `${plural(lowStock.length, 'producto', 'productos')} con stock bajo`,
      note:
        lowStock.length === 1
          ? `${firstLow.name} · ${firstLow.available} de mínimo ${firstLow.minimum}`
          : lowStock
              .slice(0, 3)
              .map((row) => row.name)
              .join(', ') + (lowStock.length > 3 ? '…' : ''),
    },
  ].filter((item) => !!item)
  return <AttentionCard items={items} warehouseId={warehouseId} />
}
