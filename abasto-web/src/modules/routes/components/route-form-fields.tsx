import {
  Field,
  FieldInput,
  FieldSelect,
} from '#/modules/inventory/components/form-controls'
import { RouteColorPicker } from '#/modules/routes/components/route-color-picker'

export type RouteFormValue = { name: string; color: string; riderId: string }

type RouteFormFieldsProps = {
  value: RouteFormValue
  onChange: (value: RouteFormValue) => void
  riders: ReadonlyArray<{ id: string; name: string }>
  disabled?: boolean
  autoFocus?: boolean
}

/** Name, color and usual rider of a route (new route form and details). */
export function RouteFormFields({
  value,
  onChange,
  riders,
  disabled = false,
  autoFocus = false,
}: RouteFormFieldsProps) {
  return (
    <>
      <Field label="Nombre">
        <FieldInput
          autoFocus={autoFocus}
          value={value.name}
          maxLength={80}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
        />
      </Field>
      <Field label="Color en el mapa">
        <RouteColorPicker
          value={value.color}
          disabled={disabled}
          onChange={(color) => onChange({ ...value, color })}
        />
      </Field>
      <Field label="Repartidor habitual (opcional)">
        <FieldSelect
          value={value.riderId}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...value, riderId: event.target.value })
          }
        >
          <option value="">Sin repartidor</option>
          {riders.map((rider) => (
            <option key={rider.id} value={rider.id}>
              {rider.name}
            </option>
          ))}
        </FieldSelect>
      </Field>
    </>
  )
}
