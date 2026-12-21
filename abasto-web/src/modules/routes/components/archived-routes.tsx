import { ArchiveRestoreIcon } from 'lucide-react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'
import type { RouteSummary } from '#/modules/routes/server/routes-overview'

/** Collapsed list of archived routes with a restore action. */
export function ArchivedRoutes({
  warehouseId,
  routes,
}: {
  warehouseId: string
  routes: ReadonlyArray<RouteSummary>
}) {
  const actions = useRouteActions(warehouseId)
  if (!routes.length) return null
  return (
    <details className="rounded-[12px] border border-[#eee7e0] bg-white p-3">
      <summary className="cursor-pointer text-sm font-[650] text-ink-muted">
        Archivadas ({routes.length})
      </summary>
      <ul className="mt-3 grid gap-2">
        {routes.map((route) => (
          <li key={route.id} className="flex items-center gap-2.5">
            <ColorDot color={route.color} />
            <span className="min-w-0 flex-1 truncate text-sm">
              {route.name}
            </span>
            <ActionButton
              disabled={actions.pending}
              onClick={() => void actions.setActive(route.id, true)}
            >
              <ArchiveRestoreIcon size={18} />
              Restaurar
            </ActionButton>
          </li>
        ))}
      </ul>
    </details>
  )
}
