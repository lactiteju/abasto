import { useRef, useState } from 'react'
import { BanIcon, CheckIcon } from 'lucide-react'

import { NativeSelect } from '#/components/native-select'
import { Input } from '#/components/ui/input'
import { stopFailReasons } from '#/modules/deliveries/lib/stop-marks'
import type {
  StopFailAction,
  StopFailReason,
} from '#/modules/deliveries/lib/stop-marks'
import type { PlanStopView } from '#/modules/deliveries/services/delivery-plans'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { formatCents, parsePesos } from '#/modules/pricing/lib/money'

export type StopMarkActions = {
  onDelivered: (input: {
    stopId: string
    markId: string
    cashReportedCents: number | null
  }) => Promise<unknown>
  onFailed: (input: {
    stopId: string
    markId: string
    reason: StopFailReason
    note: string
    action: StopFailAction
  }) => Promise<unknown>
}

type StopMarkFormProps = StopMarkActions & {
  stop: Pick<PlanStopView, 'id' | 'totalCents' | 'cashTenderedCents'>
  disabled: boolean
}

type Mode = 'idle' | 'delivered' | 'failed'

/** Marks one pending stop: delivered (with the cash declared) or not delivered. */
export function StopMarkForm({
  stop,
  disabled,
  onDelivered,
  onFailed,
}: StopMarkFormProps) {
  const [mode, setMode] = useState<Mode>('idle')
  const [cash, setCash] = useState('')
  const [reason, setReason] = useState<StopFailReason>('No estaba')
  const [note, setNote] = useState('')
  const [action, setAction] = useState<StopFailAction>('Reprogramar')
  const [error, setError] = useState<string | null>(null)
  // One id per attempt: a retry of the same click is idempotent on the server.
  const markId = useRef<string>(crypto.randomUUID())

  const open = (next: Mode) => {
    markId.current = crypto.randomUUID()
    setError(null)
    setCash(((stop.cashTenderedCents ?? stop.totalCents) / 100).toFixed(2))
    setMode(next)
  }

  if (mode === 'idle') {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          tone="primary"
          className="min-h-9 flex-1 px-3"
          disabled={disabled}
          onClick={() => open('delivered')}
        >
          <CheckIcon size={16} />
          Entregado
        </ActionButton>
        <ActionButton
          className="min-h-9 flex-1 px-3"
          disabled={disabled}
          onClick={() => open('failed')}
        >
          <BanIcon size={16} />
          No entregado
        </ActionButton>
      </div>
    )
  }

  const submit = async () => {
    if (mode === 'delivered') {
      const parsed = cash.trim() ? parsePesos(cash) : null
      if (parsed && !parsed.ok) return setError(parsed.message)
      const done = await onDelivered({
        stopId: stop.id,
        markId: markId.current,
        cashReportedCents: parsed?.ok ? parsed.value : null,
      })
      if (done) setMode('idle')
      return
    }
    const done = await onFailed({
      stopId: stop.id,
      markId: markId.current,
      reason,
      note,
      action,
    })
    if (done) setMode('idle')
  }

  return (
    <form
      className="grid gap-2 rounded-[10px] bg-[#faf6f1] p-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {mode === 'delivered' ? (
        <label className="grid gap-1 text-xs font-[650] text-[#503f45]">
          Efectivo que recibió el repartidor (total{' '}
          {formatCents(stop.totalCents)})
          <Input
            inputMode="decimal"
            value={cash}
            className="h-10 text-sm"
            onChange={(event) => setCash(event.target.value)}
          />
        </label>
      ) : (
        <>
          <label className="grid gap-1 text-xs font-[650] text-[#503f45]">
            Motivo
            <NativeSelect
              size="sm"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value as StopFailReason)
              }
            >
              {stopFailReasons.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </NativeSelect>
          </label>
          {reason === 'Otro' && (
            <label className="grid gap-1 text-xs font-[650] text-[#503f45]">
              ¿Qué pasó?
              <Input
                value={note}
                maxLength={200}
                className="h-10 text-sm"
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          )}
          <label className="grid gap-1 text-xs font-[650] text-[#503f45]">
            ¿Qué hacemos con el pedido?
            <NativeSelect
              size="sm"
              value={action}
              onChange={(event) =>
                setAction(event.target.value as StopFailAction)
              }
            >
              <option value="Reprogramar">Reprogramar para otro día</option>
              <option value="Cancelar">Cancelar y regresar stock</option>
            </NativeSelect>
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-[#a3173f]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <ActionButton
          type="submit"
          tone="primary"
          className="min-h-9 flex-1 px-3"
          disabled={disabled}
        >
          {mode === 'delivered' ? 'Confirmar entrega' : 'Confirmar'}
        </ActionButton>
        <ActionButton
          type="button"
          className="min-h-9 px-3"
          disabled={disabled}
          onClick={() => setMode('idle')}
        >
          Cancelar
        </ActionButton>
      </div>
    </form>
  )
}
