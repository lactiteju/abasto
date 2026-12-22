import { useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { FormError } from '#/modules/inventory/components/info-blocks'
import { RouteFormFields } from '#/modules/routes/components/route-form-fields'
import type { RouteFormValue } from '#/modules/routes/components/route-form-fields'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'
import type { RouteSummary } from '#/modules/routes/server/routes-overview'

/** Rename, recolor or change the usual rider of the selected route. */
export function RouteDetailsForm({
  warehouseId,
  route,
  riders,
}: {
  warehouseId: string
  route: RouteSummary
  riders: ReadonlyArray<{ id: string; name: string }>
}) {
  const actions = useRouteActions(warehouseId)
  const initial: RouteFormValue = {
    name: route.name,
    color: route.color,
    riderId: route.defaultRiderId ?? '',
  }
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const changed =
    value.name !== initial.name ||
    value.color !== initial.color ||
    value.riderId !== initial.riderId

  async function submit() {
    if (!value.name.trim()) return setError('Escribe el nombre del recorrido.')
    setError(null)
    await actions.update({
      routeId: route.id,
      name: value.name,
      color: value.color,
      defaultRiderId: value.riderId || null,
    })
  }

  return (
    <form
      aria-label={`Datos del recorrido ${route.name}`}
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <RouteFormFields
        value={value}
        riders={riders}
        disabled={actions.pending}
        onChange={setValue}
      />
      {error && <FormError>{error}</FormError>}
      <div>
        <ActionButton type="submit" disabled={actions.pending || !changed}>
          Guardar datos
        </ActionButton>
      </div>
    </form>
  )
}
