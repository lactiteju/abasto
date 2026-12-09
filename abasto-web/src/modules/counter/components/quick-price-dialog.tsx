import { PencilIcon } from 'lucide-react'
import { useState } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { useInlineAction } from '#/modules/catalog/hooks/use-inline-action'
import { ActionButton } from '#/modules/counter/components/action-button'
import { FieldInput } from '#/modules/counter/components/form-controls'
import { setCustomerPriceFn } from '#/modules/customers/server/customers'
import { formatCents, parsePesos } from '#/modules/pricing/lib/money'
import { setPricesFn } from '#/modules/pricing/server/pricing'
import { cn } from '#/lib/utils/cn'

type Scope = 'customer' | 'list'

type QuickPriceProps = {
  warehouseId: string
  warehouseName: string
  presentationId: string
  label: string
  /** Price shown now in the sale, in cents. */
  currentCents: number
  customer: { id: string; name: string } | null
  canEditList: boolean
  canEditCustomer: boolean
  /** Called after a save so the sale re-quotes. */
  onSaved: () => void
}

/** ✎ next to a price in Nueva venta: fix it for this customer or for the warehouse. */
export function QuickPriceButton(props: QuickPriceProps) {
  const [open, setOpen] = useState(false)
  if (!props.canEditList && !props.canEditCustomer) return null
  return (
    <>
      <button
        type="button"
        aria-label={`Cambiar precio de ${props.label}`}
        title="Cambiar precio"
        onClick={() => setOpen(true)}
        className="ml-1 inline-grid size-7 place-items-center rounded-md align-middle text-[#9c898f] hover:bg-[#f3ede8] hover:text-[#3b2251]"
      >
        <PencilIcon size={14} aria-hidden />
      </button>
      {open && <QuickPriceDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function QuickPriceDialog({
  warehouseId,
  warehouseName,
  presentationId,
  label,
  currentCents,
  customer,
  canEditList,
  canEditCustomer,
  onSaved,
  onClose,
}: QuickPriceProps & { onClose: () => void }) {
  const inline = useInlineAction()
  const customerAllowed = canEditCustomer && customer !== null
  const [scope, setScope] = useState<Scope>(
    customerAllowed ? 'customer' : 'list',
  )
  const [text, setText] = useState((currentCents / 100).toFixed(2))
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const parsed = parsePesos(text)
    if (!parsed.ok) return setError(parsed.message)
    if (parsed.value <= 0) return setError('Escribe un precio mayor a cero.')
    setError(null)
    const failure =
      scope === 'customer' && customer
        ? await inline(
            () =>
              setCustomerPriceFn({
                data: {
                  warehouseId,
                  customerId: customer.id,
                  presentationId,
                  priceCents: parsed.value,
                },
              }),
            `Precio especial guardado para ${customer.name}.`,
          )
        : await inline(
            () =>
              setPricesFn({
                data: {
                  warehouseId,
                  prices: [{ presentationId, priceCents: parsed.value }],
                },
              }),
            `Precio de lista actualizado en ${warehouseName}.`,
          )
    if (failure) return setError(failure)
    onSaved()
    onClose()
  }

  const option = (
    value: Scope,
    title: string,
    hint: string,
    enabled: boolean,
  ) => (
    <label
      className={cn(
        'flex cursor-pointer gap-3 rounded-[10px] border p-3 text-sm',
        scope === value ? 'border-primary bg-[#fdf2f5]' : 'border-[#e8e1e3]',
        !enabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <input
        type="radio"
        name="price-scope"
        className="mt-0.5 accent-primary"
        checked={scope === value}
        disabled={!enabled}
        onChange={() => setScope(value)}
      />
      <span>
        <span className="block font-[650] text-[#3b2251]">{title}</span>
        <span className="text-[13px] text-[#7d656d]">{hint}</span>
      </span>
    </label>
  )

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Cambiar precio</DialogTitle>
          <DialogDescription>
            {label} · ahora {formatCents(currentCents)}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <label className="grid gap-[7px] text-[13px] font-medium text-[#513f45]">
            Nuevo precio
            <FieldInput
              autoFocus
              inputMode="decimal"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <div className="grid gap-2" role="radiogroup" aria-label="Aplicar a">
            {canEditCustomer &&
              option(
                'customer',
                customer
                  ? `Solo para ${customer.name}`
                  : 'Solo para este cliente',
                customer
                  ? 'Se guarda como su precio especial desde 1 unidad.'
                  : 'Elige un cliente en la venta para usar esta opción.',
                customerAllowed,
              )}
            {canEditList &&
              option(
                'list',
                `Para todos en ${warehouseName}`,
                'Cambia el precio de lista; queda en el historial de precios.',
                true,
              )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <ActionButton type="button" onClick={onClose}>
              Cancelar
            </ActionButton>
            <ActionButton
              type="submit"
              tone="primary"
              disabled={inline.pending}
            >
              {inline.pending ? 'Guardando…' : 'Guardar y aplicar'}
            </ActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
