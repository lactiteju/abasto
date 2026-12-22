import { PackageIcon, TruckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { LargeDialog } from '#/components/large-dialog'
import { outingKindLabel } from '#/modules/outings/lib/outing-view'

type Props = {
  /** Why a sale outing cannot start now, or null. */
  saleBlock: string | null
  deliveryBlock: string | null
  onSale: () => void
  onDelivery: () => void
  onClose: () => void
}

/** «Nueva salida»: asks which kind of outing. */
export function NewOutingDialog({
  saleBlock,
  deliveryBlock,
  onSale,
  onDelivery,
  onClose,
}: Props) {
  return (
    <LargeDialog
      title="Nueva salida"
      description="Elige qué va a hacer el repartidor."
      onClose={onClose}
    >
      <KindOption
        id="salida-venta"
        icon={TruckIcon}
        title={outingKindLabel.venta}
        detail="Carga producto para vender a lo largo de un recorrido."
        blocked={saleBlock}
        onSelect={onSale}
      />
      <KindOption
        id="salida-entrega"
        icon={PackageIcon}
        title={outingKindLabel.entrega}
        detail="Elige pedidos listos y asígnalos a un repartidor."
        blocked={deliveryBlock}
        onSelect={onDelivery}
      />
    </LargeDialog>
  )
}

function KindOption({
  id,
  icon: Icon,
  title,
  detail,
  blocked,
  onSelect,
}: {
  id: string
  icon: LucideIcon
  title: string
  detail: string
  blocked: string | null
  onSelect: () => void
}) {
  return (
    <div className="grid gap-1.5">
      <button
        type="button"
        disabled={blocked !== null}
        aria-describedby={blocked ? `${id}-motivo` : undefined}
        onClick={onSelect}
        className="flex items-start gap-3 rounded-[12px] border border-[#eee7e0] bg-white p-4 text-left outline-none hover:border-[#5b2a86] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-55 disabled:hover:border-[#eee7e0]"
      >
        <Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span className="grid gap-0.5">
          <strong className="text-[15px] text-ink-heading">{title}</strong>
          <span className="text-xs text-ink-muted">{detail}</span>
        </span>
      </button>
      {blocked && (
        <small id={`${id}-motivo`} className="text-xs text-[#785e67]">
          {blocked}
        </small>
      )}
    </div>
  )
}
