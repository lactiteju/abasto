import { useState } from 'react'

import { DataTable, CellNote, TableWrap, Td, Th } from '#/components/data-table'
import { ProductImage } from '#/components/product-image'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { FieldInput } from '#/modules/inventory/components/form-controls'
import {
  FormError,
  WarningInline,
} from '#/modules/inventory/components/info-blocks'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { splitBaseUnits } from '#/modules/inventory/lib/quantity'
import { useTransferActions } from '#/modules/transfers/hooks/use-transfer-actions'
import {
  receiveInputFromDraft,
  receivedUnitsText,
  shortageOf,
} from '#/modules/transfers/lib/transfer-drafts'
import {
  receiveShortageWarning,
  lineBoxes,
  totalBoxes,
} from '#/modules/transfers/lib/transfer-labels'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

type Entry = { packs: string; loose: string }

function fullEntry(quantity: number, factor: number): Entry {
  if (factor <= 1) return { packs: '0', loose: String(quantity) }
  const { packs, loose } = splitBaseUnits(quantity, factor)
  return { packs: String(packs), loose: String(loose) }
}

/** Moves focus to the next enabled input of the table (Enter = next field). */
function focusNext(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  const inputs = Array.from(
    event.currentTarget.form?.querySelectorAll<HTMLInputElement>(
      'input[data-receive]:not(:disabled)',
    ) ?? [],
  )
  const next = inputs[inputs.indexOf(event.currentTarget) + 1]
  if (!next) return
  event.preventDefault()
  next.focus()
  next.select()
}

type ReceiveDialogProps = {
  transfer: TransferListItem
  onClose: () => void
}

/** Per-line received quantities (start full); shows the shortage as it is typed. */
export function ReceiveDialog({ transfer, onClose }: ReceiveDialogProps) {
  const actions = useTransferActions()
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(
      transfer.lines.map((line) => [
        line.id,
        fullEntry(line.quantity, line.factor),
      ]),
    ),
  )
  const [error, setError] = useState<string | null>(null)

  const drafts = transfer.lines.map((line) => ({
    lineId: line.id,
    sent: line.quantity,
    received: receivedUnitsText({
      ...(entries[line.id] ?? { packs: '', loose: '' }),
      factor: line.factor,
    }),
  }))
  const receivedByLine = new Map(
    drafts.map((draft) => [draft.lineId, Number(draft.received) || 0]),
  )

  function change(
    line: (typeof transfer.lines)[number],
    field: keyof Entry,
    text: string,
  ) {
    const digits = text.replace(/\D/g, '')
    const current = entries[line.id] ?? { packs: '', loose: '' }
    const next = { ...current, [field]: digits }
    // Capped at what was sent.
    const total = Number(receivedUnitsText({ ...next, factor: line.factor }))
    setEntries({
      ...entries,
      [line.id]:
        total > line.quantity ? fullEntry(line.quantity, line.factor) : next,
    })
  }
  const shortage = shortageOf(drafts)

  async function submit() {
    const parsed = receiveInputFromDraft(transfer.id, drafts)
    if (!parsed.ok) return setError(parsed.message)
    setError(null)
    const result = await actions.receive(parsed.value)
    if (result) onClose()
  }

  return (
    <InventoryDialog
      title="Confirmar recepción"
      eyebrow={`DESDE ${transfer.fromWarehouseName.toUpperCase()}`}
      description="Escribe lo que llegó de cada lote. Lo que llegue entra a tu almacén con el mismo código, caducidad y costo; lo que no llegó regresa al almacén de origen."
      size="wide"
      onClose={onClose}
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <TableWrap className="max-h-[60vh] overflow-y-auto rounded-xl border border-[#f1ebe5]">
          <DataTable>
            <thead className="sticky top-0 z-10">
              <tr>
                <Th>Producto</Th>
                <Th>Lote</Th>
                <Th>Enviado</Th>
                <Th>Cajas</Th>
                <Th>Piezas</Th>
              </tr>
            </thead>
            <tbody>
              {transfer.lines.map((line) => {
                const entry = entries[line.id] ?? { packs: '', loose: '' }
                return (
                  <tr key={line.id}>
                    <Td>
                      <span className="flex items-stretch gap-3">
                        <span className="flex min-h-[72px] w-[72px] shrink-0 items-center justify-center self-stretch overflow-hidden rounded-lg bg-[#faf9f7]">
                          <ProductImage
                            src={line.imageUrl}
                            name={line.productName}
                            className="size-full max-h-[96px] object-contain p-1 mix-blend-multiply"
                            placeholderClassName="size-7"
                          />
                        </span>
                        <span>
                          <strong className="font-semibold">
                            {line.productName}
                          </strong>
                          <CellNote>SKU {line.sku || '—'}</CellNote>
                        </span>
                      </span>
                    </Td>
                    <Td>
                      {line.lotCode || '—'}
                      {line.expiresOn && (
                        <CellNote>Caduca {line.expiresOn}</CellNote>
                      )}
                    </Td>
                    <Td>{lineBoxes(line.quantity, line)}</Td>
                    <Td>
                      <FieldInput
                        data-receive
                        inputMode="numeric"
                        className="w-20"
                        aria-label={`Cajas recibidas de ${line.productName}`}
                        disabled={line.factor <= 1}
                        value={entry.packs}
                        onChange={(event) =>
                          change(line, 'packs', event.target.value)
                        }
                        onKeyDown={focusNext}
                      />
                    </Td>
                    <Td>
                      <FieldInput
                        data-receive
                        inputMode="numeric"
                        className="w-20"
                        aria-label={`Piezas recibidas de ${line.productName}`}
                        value={entry.loose}
                        onChange={(event) =>
                          change(line, 'loose', event.target.value)
                        }
                        onKeyDown={focusNext}
                      />
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </DataTable>
        </TableWrap>
        <p className="text-[13px] text-[#513f45]">
          Enviado: {totalBoxes(transfer.lines, (l) => l.quantity)} · Recibido:{' '}
          {totalBoxes(transfer.lines, (l) => receivedByLine.get(l.id) ?? 0)}
        </p>
        {shortage > 0 && (
          <WarningInline>
            {receiveShortageWarning(shortage, transfer.lines)}
          </WarningInline>
        )}
        {error && <FormError>{error}</FormError>}
        <DialogActions>
          <ActionButton type="button" onClick={onClose}>
            Cancelar
          </ActionButton>
          <ActionButton tone="primary" type="submit" disabled={actions.pending}>
            {shortage > 0 ? 'Recibir parcial' : 'Confirmar recepción'}
          </ActionButton>
        </DialogActions>
      </form>
    </InventoryDialog>
  )
}
