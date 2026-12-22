import { formatCents } from '#/modules/pricing/lib/money'
import { AttentionCard } from '#/modules/reports/components/attention-card'
import { plural } from '#/modules/reports/components/plural'
import { shortDay, stockAlertSummary } from '#/modules/reports/lib/owner-series'
import type { StockAlerts } from '#/modules/reports/types/reports'

/** What needs attention across the whole business, today. */
export function OwnerAttention({ stockAlerts }: { stockAlerts: StockAlerts }) {
  const summary = stockAlertSummary(stockAlerts)
  const expired = stockAlerts.expired.length
  const items = [
    expired > 0 && {
      key: 'expired',
      urgent: true,
      title: `${plural(expired, 'lote vencido', 'lotes vencidos')} con existencia`,
      note: 'Sácalos de la venta.',
    },
    summary.expiringCount > 0 && {
      key: 'expiring',
      urgent: true,
      title: `${plural(summary.expiringCount, 'lote caduca', 'lotes caducan')} en ${stockAlerts.expiringDays} días`,
      note: `${formatCents(summary.expiringValueCents)} a costo${summary.nextExpiry ? ` · el más próximo, ${shortDay(summary.nextExpiry)}` : ''}`,
    },
    summary.lowStockCount > 0 && {
      key: 'low',
      urgent: false,
      title: `${plural(summary.lowStockCount, 'producto', 'productos')} con stock bajo`,
      note: summary.lowStockByWarehouse.map((item) => item.name).join(', '),
    },
  ].filter((item) => item !== false)
  return <AttentionCard items={items} />
}
