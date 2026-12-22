import { useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { FormError } from '#/modules/inventory/components/info-blocks'
import { RouteFormFields } from '#/modules/routes/components/route-form-fields'
import type { RouteFormValue } from '#/modules/routes/components/route-form-fields'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'

type NewRouteFormProps = {
  warehouseId: string
  riders: ReadonlyArray<{ id: string; name: string }>
  /** Palette color suggested by default (next unused). */
  suggestedColor: string
  onCancel: () => void
  /** Called with the new route id so the panel selects it. */
  onCreated: (routeId: string) => void
}

/** Inline "Nuevo recorrido" form in the panel; no dialog, no separate page. */
export function NewRouteForm({
  warehouseId,
  riders,
  suggestedColor,
  onCancel,
  onCreated,
}: NewRouteFormProps) {
  const actions = useRouteActions(warehouseId)
  const [value, setValue] = useState<RouteFormValue>({
    name: '',
    color: suggestedColor,
    riderId: '',
  })
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!value.name.trim()) return setError('Escribe el nombre del recorrido.')
    setError(null)
    const result = await actions.create({
      warehouseId,
      name: value.name,
      color: value.color,
      defaultRiderId: value.riderId || null,
    })
    if (result) onCreated(result.data.id)
  }

  return (
    <form
      aria-label="Nuevo recorrido"
      className="grid gap-3 rounded-[12px] border border-[#e6dfeb] bg-white p-3.5"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <p className="text-sm text-ink-muted">
        Sale del almacén, pasa por los puntos que marques en el mapa y regresa.
      </p>
      <RouteFormFields
        autoFocus
        value={value}
        riders={riders}
        disabled={actions.pending}
        onChange={setValue}
      />
      {error && <FormError>{error}</FormError>}
      <div className="flex flex-wrap gap-2.5">
        <ActionButton tone="primary" type="submit" disabled={actions.pending}>
          Crear recorrido
        </ActionButton>
        <ActionButton type="button" onClick={onCancel}>
          Cancelar
        </ActionButton>
      </div>
    </form>
  )
}
