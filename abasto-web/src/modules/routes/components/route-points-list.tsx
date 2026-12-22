import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from 'lucide-react'

import { IconButton } from '#/modules/inventory/components/action-button'
import { FieldInput } from '#/modules/inventory/components/form-controls'
import type { DraftPoint } from '#/modules/routes/lib/route-draft'

type RoutePointsListProps = {
  points: ReadonlyArray<DraftPoint>
  disabled: boolean
  onLabel: (index: number, label: string) => void
  onMove: (from: number, to: number) => void
  onRemove: (index: number) => void
  onHover: (index: number | null) => void
}

/** Ordered points beside the map: label, move up/down and delete. */
export function RoutePointsList({
  points,
  disabled,
  onLabel,
  onMove,
  onRemove,
  onHover,
}: RoutePointsListProps) {
  if (!points.length) {
    return (
      <p className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-[#91757e]">
        Haz clic en el mapa para agregar un punto. Los puntos aparecerán aquí,
        numerados en el orden en que se visitan.
      </p>
    )
  }
  return (
    <ol className="grid gap-2" aria-label="Puntos del recorrido">
      {points.map((point, index) => (
        <li
          key={point.key}
          onMouseEnter={() => onHover(index)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(index)}
          onBlur={() => onHover(null)}
          className="flex items-center gap-2 rounded-[10px] border border-[#eee7e0] bg-white p-2"
        >
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#c81d4e] text-xs font-bold text-white"
          >
            {index + 1}
          </span>
          <FieldInput
            aria-label={`Etiqueta del punto ${index + 1}`}
            placeholder={`Punto ${index + 1}`}
            value={point.label}
            maxLength={80}
            disabled={disabled}
            className="min-h-10"
            onChange={(event) => onLabel(index, event.target.value)}
          />
          <IconButton
            type="button"
            aria-label={`Subir punto ${index + 1}`}
            disabled={disabled || index === 0}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUpIcon className="size-4" />
          </IconButton>
          <IconButton
            type="button"
            aria-label={`Bajar punto ${index + 1}`}
            disabled={disabled || index === points.length - 1}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDownIcon className="size-4" />
          </IconButton>
          <IconButton
            type="button"
            aria-label={`Eliminar punto ${index + 1}`}
            disabled={disabled}
            onClick={() => onRemove(index)}
          >
            <Trash2Icon className="size-4" />
          </IconButton>
        </li>
      ))}
    </ol>
  )
}
