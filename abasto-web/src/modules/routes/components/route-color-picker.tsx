import { CheckIcon } from 'lucide-react'

import { cn } from '#/lib/utils/cn'
import { ROUTE_COLORS } from '#/modules/routes/lib/route-colors'

/** Round swatch of a route color. */
export function ColorDot({
  color,
  className,
}: {
  color: string
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-3.5 shrink-0 rounded-full', className)}
      style={{ backgroundColor: color }}
    />
  )
}

type RouteColorPickerProps = {
  value: string
  onChange: (color: string) => void
  disabled?: boolean
  label?: string
}

/** Palette swatches as a radio group; the chosen one shows a check. */
export function RouteColorPicker({
  value,
  onChange,
  disabled = false,
  label = 'Color del recorrido',
}: RouteColorPickerProps) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {ROUTE_COLORS.map((color) => {
        const checked = color.value === value
        return (
          <button
            key={color.value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={color.name}
            title={color.name}
            disabled={disabled}
            onClick={() => onChange(color.value)}
            className={cn(
              'flex size-8 items-center justify-center rounded-full border-2 border-white text-white shadow-[0_0_0_1px_#d9cfc7] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#5b2a86] disabled:opacity-50',
              checked && 'shadow-[0_0_0_2px_#2a1d33]',
            )}
            style={{ backgroundColor: color.value }}
          >
            {checked && (
              <CheckIcon size={16} strokeWidth={3} aria-hidden="true" />
            )}
          </button>
        )
      })}
    </div>
  )
}
