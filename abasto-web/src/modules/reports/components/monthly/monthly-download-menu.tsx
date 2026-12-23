import { ChevronDownIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps } from 'react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils/cn'
import type { MonthlyDownloadKind } from '#/modules/reports/components/monthly/monthly-download'
import { ActionButton } from '#/modules/reports/components/report-buttons'

const reports: Array<{
  kind: MonthlyDownloadKind
  label: string
  /** The report is made of sales: nothing to print without them. */
  needsSales: boolean
}> = [
  { kind: 'daily', label: 'Venta y ganancia diaria', needsSales: true },
  { kind: 'boxes', label: 'Cajas por producto', needsSales: true },
  { kind: 'entries', label: 'Entradas de proveedor', needsSales: false },
  { kind: 'cost', label: 'Inventario a costo', needsSales: false },
]

const item =
  'h-auto min-h-11 w-full justify-start rounded-lg px-3 py-2 text-left font-normal text-ink-row'

type DownloadItemsProps = {
  hasSales: boolean
  onPick: (kind: MonthlyDownloadKind) => void
}

/** The four reports of the month, as menu items. */
export function DownloadItems({ hasSales, onPick }: DownloadItemsProps) {
  return reports.map(({ kind, label, needsSales }) => (
    <li key={kind} role="none">
      <Button
        variant="ghost"
        type="button"
        role="menuitem"
        className={item}
        disabled={needsSales && !hasSales}
        onClick={() => onPick(kind)}
      >
        {label}
      </Button>
    </li>
  ))
}

type DownloadChoiceMenuProps = DownloadItemsProps & {
  /** Id of the list, one per menu. */
  id: string
  /** Name of the list. */
  name: string
  /** Text of the button. */
  label: string
  tone?: ComponentProps<typeof ActionButton>['tone']
  /** Where the list opens from. */
  align: string
  /** A file of this menu is being built. */
  busy: boolean
  disabled: boolean
}

/** A button that opens the choice between the month's reports. */
export function DownloadChoiceMenu({
  id,
  name,
  label,
  tone,
  align,
  busy,
  disabled,
  hasSales,
  onPick,
}: DownloadChoiceMenuProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = ({ target }: PointerEvent) => {
      if (!root.current?.contains(target as Node)) setOpen(false)
    }
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <ActionButton
        tone={tone}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {busy ? 'Generando…' : label}
        <ChevronDownIcon size={16} aria-hidden />
      </ActionButton>
      {open && (
        <ul
          id={id}
          role="menu"
          aria-label={name}
          className={cn(
            'absolute top-[calc(100%+6px)] z-20 w-[230px] rounded-xl border border-border bg-white p-1.5 shadow-[0_8px_24px_#2a1c3622]',
            align,
          )}
        >
          <DownloadItems
            hasSales={hasSales}
            onPick={(kind) => {
              setOpen(false)
              onPick(kind)
            }}
          />
        </ul>
      )}
    </div>
  )
}
