import { Link } from '@tanstack/react-router'

import { cn } from '#/lib/utils/cn'
import { Panel } from '#/modules/reports/components/owner/owner-panel'

export type AttentionItem = {
  key: string
  urgent: boolean
  title: string
  note: string
}

/** "Requiere atención": what needs a look in the stock, with its way there. */
export function AttentionCard({
  items,
  warehouseId,
}: {
  items: Array<AttentionItem>
  /** Opens the inventory on this warehouse. */
  warehouseId?: string
}) {
  return (
    <Panel className="px-[18px] py-4">
      <h3 className="mb-1 text-[15px] font-[650] text-ink-figure">
        Requiere atención
      </h3>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          Sin lotes por caducar ni productos con stock bajo.
        </p>
      ) : (
        <ul>
          {items.map((item) => (
            <li
              key={item.key}
              className="flex items-start gap-2.5 border-b border-row-border py-2.5 first:pt-1 last:border-b-0 last:pb-0"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-px grid size-[22px] flex-none place-items-center rounded-full text-xs font-extrabold',
                  item.urgent
                    ? 'bg-status-red-bg text-destructive'
                    : 'bg-status-amber-bg text-[#7a5714]',
                )}
              >
                !
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block text-[13px] font-[650] text-ink-figure">
                  {item.title}
                </strong>
                <small className="block text-xs text-muted-foreground">
                  {item.note}
                </small>
              </div>
              <Link
                to="/inventario"
                search={warehouseId ? { almacen: warehouseId } : {}}
                aria-label={`Ver en inventario: ${item.title}`}
                className="py-0.5 text-[13px] font-[650] text-ink-link hover:underline"
              >
                Ver
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
