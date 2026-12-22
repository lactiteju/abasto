import { useState } from 'react'
import { ArchiveIcon, RouteIcon, SaveIcon, SparklesIcon } from 'lucide-react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { DiscardChangesDialog } from '#/modules/routes/components/discard-changes-dialog'
import { RouteDetailsForm } from '#/modules/routes/components/route-details-form'
import { RoutePointsList } from '#/modules/routes/components/route-points-list'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'
import {
  relabelPoint,
  removePoint,
  reorderPoint,
  toSaveInput,
} from '#/modules/routes/lib/route-draft'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import type { DraftPoint } from '#/modules/routes/lib/route-draft'
import type { RouteSummary } from '#/modules/routes/server/routes-overview'

type RouteItemBodyProps = {
  warehouseId: string
  route: RouteSummary
  riders: ReadonlyArray<{ id: string; name: string }>
  draft: ReadonlyArray<DraftPoint>
  setDraft: (update: (draft: ReadonlyArray<DraftPoint>) => DraftPoint[]) => void
  dirty: boolean
  onHover: (index: number | null) => void
  onArchived: () => void
}

/** Expanded route: points, path actions, details and archive. */
export function RouteItemBody({
  warehouseId,
  route,
  riders,
  draft,
  setDraft,
  dirty,
  onHover,
  onArchived,
}: RouteItemBodyProps) {
  const actions = useRouteActions(warehouseId)
  const [confirming, setConfirming] = useState(false)
  const pending = actions.pending
  const hasPath = route.geometry !== null
  const empty = draft.length === 0
  const status = empty
    ? 'Sin puntos todavía'
    : dirty
      ? 'Cambios sin guardar'
      : hasPath
        ? `${formatKm(route.distanceKm)} · ${formatMinutes(route.durationMin)} · regreso al almacén`
        : 'Trazo sin calcular'

  async function archive() {
    if (await actions.setActive(route.id, false)) onArchived()
  }

  return (
    <div className="grid gap-4 pt-1 pb-3">
      <p
        aria-live="polite"
        className="min-h-6 text-sm font-semibold whitespace-nowrap text-[#4a2670]"
      >
        {status}
      </p>
      <div className="flex flex-wrap gap-2">
        <ActionButton
          tone="secondary"
          disabled={pending || !dirty}
          onClick={() => void actions.savePoints(route.id, toSaveInput(draft))}
        >
          <SaveIcon size={18} />
          Guardar
        </ActionButton>
        <ActionButton
          tone={dirty || !hasPath ? 'primary' : 'secondary'}
          disabled={pending || empty}
          onClick={() =>
            void (dirty
              ? actions.saveAndOptimize(route.id, toSaveInput(draft))
              : actions.optimize(route.id))
          }
        >
          <SparklesIcon size={18} />
          Optimizar
        </ActionButton>
        <ActionButton
          disabled={pending || empty}
          onClick={() =>
            void (dirty
              ? actions.saveAndRecompute(route.id, toSaveInput(draft))
              : actions.recompute(route.id))
          }
        >
          <RouteIcon size={18} />
          Recalcular en este orden
        </ActionButton>
      </div>
      <p className="min-h-8 text-xs text-[#7d6b72]">
        Haz clic en el mapa para agregar puntos y arrastra un marcador para
        moverlo. Optimizar elige el orden más rápido; Recalcular respeta el
        tuyo.
      </p>
      <RoutePointsList
        points={draft}
        disabled={pending}
        onHover={onHover}
        onLabel={(index, label) =>
          setDraft((d) => relabelPoint(d, index, label))
        }
        onMove={(from, to) => setDraft((d) => reorderPoint(d, from, to))}
        onRemove={(index) => setDraft((d) => removePoint(d, index))}
      />
      <details className="rounded-[10px] border border-[#eee7e0] bg-white p-3">
        <summary className="cursor-pointer text-sm font-[650] text-ink-link">
          Nombre, color y repartidor
        </summary>
        <div className="mt-3">
          <RouteDetailsForm
            key={`${route.id}:${String(route.updatedAt)}`}
            warehouseId={warehouseId}
            route={route}
            riders={riders}
          />
        </div>
      </details>
      <div>
        <ActionButton
          disabled={pending}
          onClick={() => (dirty ? setConfirming(true) : void archive())}
        >
          <ArchiveIcon size={18} />
          Archivar recorrido
        </ActionButton>
      </div>
      {confirming && (
        <DiscardChangesDialog
          confirmLabel="Archivar sin guardar"
          onConfirm={() => void archive()}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
