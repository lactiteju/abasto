import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { CheckIcon } from 'lucide-react'
import type { ReactElement } from 'react'

import { popupMotionClass } from '#/components/ui/popup-motion'
import { cn } from '#/lib/utils/cn'
import type { CounterDeliveriesData } from '#/modules/deliveries/lib/delivery-inputs'

type RiderMenuProps = {
  /** The button that opens the menu. */
  trigger: ReactElement
  riders: CounterDeliveriesData['riders']
  riderId: string | null
  onAssign: (riderId: string) => void
}

const item =
  'flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm text-ink-heading outline-none select-none data-disabled:cursor-default data-disabled:text-ink-muted data-highlighted:bg-muted'

/** Riders of the warehouse; choosing one assigns the delivery right away. */
export function RiderMenu({
  trigger,
  riders,
  riderId,
  onAssign,
}: RiderMenuProps) {
  return (
    <Menu modal={false}>
      <MenuTrigger render={trigger} />
      <MenuContent
        align="end"
        sideOffset={6}
        className={cn(
          'z-50 max-h-72 min-w-52 overflow-y-auto rounded-[10px] border border-border bg-popover p-1 shadow-md',
          popupMotionClass,
        )}
      >
        {riders.length === 0 && (
          <MenuItem disabled className={item}>
            Este almacén no tiene repartidores activos
          </MenuItem>
        )}
        {riders.map((rider) => (
          <MenuItem
            key={rider.id}
            className={item}
            disabled={rider.id === riderId}
            onSelect={() => onAssign(rider.id)}
          >
            {rider.name}
            {rider.id === riderId && (
              <CheckIcon size={16} aria-label="Asignado" />
            )}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
