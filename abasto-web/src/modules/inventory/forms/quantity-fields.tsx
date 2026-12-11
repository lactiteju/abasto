import {
  FieldInput,
  FieldSelect,
} from '#/modules/inventory/components/form-controls'
import { toBaseUnits } from '#/modules/inventory/lib/quantity'

type QuantityFieldsProps = {
  /** Presentations the quantity can be typed in. */
  presentations: ReadonlyArray<{ id: string; name: string; factor: number }>
  /** Base unit label, e.g. "piezas". */
  unit: string
  presentationId: string
  packs: string
  loose: string
  onChange: (
    patch: Partial<{ presentationId: string; packs: string; loose: string }>,
  ) => void
  label?: string
  /** Inside a table cell: the label is only for screen readers and no total is shown. */
  compact?: boolean
}

/** Quantity typed as packs of a presentation plus loose base units. */
export function QuantityFields({
  presentations,
  unit,
  presentationId,
  packs,
  loose,
  onChange,
  label = 'Cantidad',
  compact = false,
}: QuantityFieldsProps) {
  const presentation = presentations.find(({ id }) => id === presentationId)
  const total = presentation
    ? toBaseUnits(
        { packs, loose, factor: presentation.factor },
        { allowZero: true },
      )
    : null
  // A table cell with one presentation needs no select: its name is just a word.
  const single = compact && presentations.length === 1
  return (
    <div className="grid gap-1.5">
      <span
        className={
          compact ? 'sr-only' : 'text-[13px] font-medium text-[#513f45]'
        }
      >
        {label}
      </span>
      <div
        className={`grid gap-2 ${
          compact
            ? single
              ? 'grid-cols-[56px_auto_64px] items-center'
              : 'grid-cols-[64px_auto_72px]'
            : 'grid-cols-[1fr_1.2fr_1fr]'
        }`}
      >
        <FieldInput
          inputMode="numeric"
          aria-label={compact ? label : `${label} en presentación`}
          placeholder="0"
          value={packs}
          onChange={(event) => onChange({ packs: event.target.value })}
        />
        {single ? (
          <span
            className="text-xs text-[#6f5c63]"
            title={
              presentations[0].factor > 1
                ? `${presentations[0].name} (${presentations[0].factor} ${unit})`
                : undefined
            }
          >
            {presentations[0].name}
          </span>
        ) : (
          <FieldSelect
            aria-label="Presentación"
            value={presentationId}
            onChange={(event) =>
              onChange({ presentationId: event.target.value })
            }
          >
            {presentations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.factor > 1 ? ` (${item.factor} ${unit})` : ''}
              </option>
            ))}
          </FieldSelect>
        )}
        <FieldInput
          inputMode="numeric"
          aria-label={
            compact ? `${unit} sueltas de ${label}` : `${unit} sueltas`
          }
          placeholder={`${unit} sueltas`}
          value={loose}
          onChange={(event) => onChange({ loose: event.target.value })}
        />
      </div>
      {!compact && total?.ok && total.value > 0 && (
        <small className="text-[11px] text-[#9c888f]">
          Total: {total.value} {unit}
        </small>
      )}
    </div>
  )
}
