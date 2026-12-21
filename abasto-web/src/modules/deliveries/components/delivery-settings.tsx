import { useState } from 'react'
import { toast } from 'sonner'

import { ActionButton } from '#/modules/counter/components/action-button'
import {
  Field,
  FieldInput,
  FieldSelect,
} from '#/modules/counter/components/form-controls'
import { useDeliverySettings } from '#/modules/deliveries/hooks/use-deliveries'
import { draftOf, toDeliveryPayload } from '#/modules/deliveries/lib/ring-form'
import type {
  RingDraft,
  WarehouseDeliveryDraft,
} from '#/modules/deliveries/lib/ring-form'
import type { DeliveryAdmin } from '#/modules/deliveries/services/delivery-settings'

/** Owner only: the home-delivery flag plus each warehouse's location and distance rings. */
export function DeliverySettings({ admin }: { admin: DeliveryAdmin }) {
  const actions = useDeliverySettings()
  const [warehouseId, setWarehouseId] = useState(admin.warehouses[0]?.id ?? '')
  const warehouse = admin.warehouses.find(({ id }) => id === warehouseId)

  return (
    <div className="grid gap-4 rounded-xl border border-[#f0eae3] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <strong className="block text-sm">
            Reparto a domicilio: {admin.enabled ? 'activado' : 'desactivado'}
          </strong>
          <p className="text-[13px] text-[#7d656d]">
            Mientras esté desactivado, ni la app ni el mostrador muestran el
            reparto. Los repartos abiertos no se pierden: cancélalos desde el
            mostrador después de desactivarlo.
          </p>
        </div>
        <ActionButton
          disabled={actions.pending}
          onClick={() => actions.setEnabled(!admin.enabled)}
        >
          {admin.enabled ? 'Desactivar' : 'Activar'}
        </ActionButton>
      </div>
      <CutoffField
        key={admin.cutoff}
        initial={admin.cutoff}
        pending={actions.pending}
        onSave={actions.setCutoff}
      />
      {warehouse ? (
        <>
          <Field label="Almacén">
            <FieldSelect
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value)}
            >
              {admin.warehouses.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </FieldSelect>
          </Field>
          <WarehouseRings
            key={`${warehouse.id}:${JSON.stringify(draftOf(warehouse))}`}
            initial={draftOf(warehouse)}
            pending={actions.pending}
            onSave={(value) =>
              actions.saveWarehouse({ warehouseId: warehouse.id, ...value })
            }
          />
        </>
      ) : (
        <p className="text-[13px] text-[#7d656d]">Aún no hay almacenes.</p>
      )}
    </div>
  )
}

/** Orders placed before this local time arrive tomorrow; later ones, the day after. */
function CutoffField({
  initial,
  pending,
  onSave,
}: {
  initial: string
  pending: boolean
  onSave: (cutoff: string) => unknown
}) {
  const [value, setValue] = useState(initial)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field
        label="Hora de corte de pedidos"
        hint="Antes de esta hora el pedido llega mañana; después, pasado mañana. El cliente puede cancelar hasta esa hora."
      >
        <FieldInput
          type="time"
          className="w-32"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
      <ActionButton
        disabled={pending || !value || value === initial}
        onClick={() => onSave(value)}
      >
        Guardar hora
      </ActionButton>
    </div>
  )
}

function WarehouseRings({
  initial,
  pending,
  onSave,
}: {
  initial: WarehouseDeliveryDraft
  pending: boolean
  onSave: (value: {
    latitude: number | null
    longitude: number | null
    rings: Array<{ maxKm: number; feeCents: number }>
  }) => unknown
}) {
  const [draft, setDraft] = useState(initial)
  const setRing = (index: number, patch: Partial<RingDraft>) =>
    setDraft({
      ...draft,
      rings: draft.rings.map((ring, i) =>
        i === index ? { ...ring, ...patch } : ring,
      ),
    })

  function save() {
    const payload = toDeliveryPayload(draft)
    if (!payload.ok) {
      toast.error(payload.message)
      return
    }
    void onSave(payload.value)
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Latitud del almacén" hint="Ej. 19.432600">
          <FieldInput
            inputMode="decimal"
            value={draft.latitude}
            onChange={(event) =>
              setDraft({ ...draft, latitude: event.target.value })
            }
          />
        </Field>
        <Field label="Longitud del almacén" hint="Ej. -99.133200">
          <FieldInput
            inputMode="decimal"
            value={draft.longitude}
            onChange={(event) =>
              setDraft({ ...draft, longitude: event.target.value })
            }
          />
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium text-[#513f45]">
          Zonas por distancia (km en línea recta) y tarifa fija
        </legend>
        {draft.rings.map((ring, index) => (
          <div key={index} className="flex flex-wrap items-end gap-3">
            <Field label="Hasta (km)">
              <FieldInput
                inputMode="decimal"
                className="w-28"
                value={ring.maxKm}
                onChange={(event) =>
                  setRing(index, { maxKm: event.target.value })
                }
              />
            </Field>
            <Field label="Tarifa (MXN)">
              <FieldInput
                inputMode="decimal"
                className="w-32"
                value={ring.fee}
                onChange={(event) =>
                  setRing(index, { fee: event.target.value })
                }
              />
            </Field>
            <ActionButton
              onClick={() =>
                setDraft({
                  ...draft,
                  rings: draft.rings.filter((_, i) => i !== index),
                })
              }
            >
              Quitar
            </ActionButton>
          </div>
        ))}
        <div>
          <ActionButton
            onClick={() =>
              setDraft({
                ...draft,
                rings: [...draft.rings, { maxKm: '', fee: '' }],
              })
            }
          >
            Agregar zona
          </ActionButton>
        </div>
        <p className="text-[12px] text-[#7d656d]">
          Más allá de la última zona no hay reparto. Sin coordenadas o sin
          zonas, el almacén no ofrece reparto.
        </p>
      </fieldset>
      <div>
        <ActionButton tone="primary" disabled={pending} onClick={save}>
          Guardar zonas
        </ActionButton>
      </div>
    </div>
  )
}
