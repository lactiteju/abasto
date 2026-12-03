import { QuantityFields } from '#/modules/inventory/forms/quantity-fields'

type BoxesPiecesFieldProps = {
  /** Accessible name, e.g. "Cajas de Leche sin pedido". */
  label: string
  /** Pieces per box; a box of 1 means the product is counted by the piece. */
  boxFactor: number
  boxes: string
  pieces: string | undefined
  onChange: (patch: Partial<{ boxes: string; pieces: string }>) => void
}

/** Boxes plus loose pieces in a table cell. */
export function BoxesPiecesField({
  label,
  boxFactor,
  boxes,
  pieces,
  onChange,
}: BoxesPiecesFieldProps) {
  return (
    <QuantityFields
      compact
      label={label}
      presentations={[{ id: 'box', name: 'cajas', factor: boxFactor }]}
      unit="pz"
      presentationId="box"
      packs={boxes}
      loose={pieces ?? ''}
      onChange={(change) =>
        onChange({
          ...(change.packs === undefined ? {} : { boxes: change.packs }),
          ...(change.loose === undefined ? {} : { pieces: change.loose }),
        })
      }
    />
  )
}
