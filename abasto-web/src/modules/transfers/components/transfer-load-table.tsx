import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { lineBoxes, sortedLines } from '#/modules/transfers/lib/transfer-labels'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

/** What a transfer carries: sent and (once received) received per line, sorted by product. */
export function TransferLoadTable({
  transfer,
}: {
  transfer: Pick<TransferListItem, 'lines' | 'receivedTotal'>
}) {
  const received = transfer.receivedTotal !== null
  const lines = sortedLines(transfer.lines)
  return (
    <ListPanel className="min-h-fit">
      <ListTable>
        <ListHead>
          {[
            'Producto',
            'SKU',
            'Lote',
            'Enviado',
            ...(received ? ['Recibido'] : []),
          ]}
        </ListHead>
        <ListBody>
          {lines.map((line) => {
            const short =
              line.receivedQuantity !== null &&
              line.receivedQuantity !== line.quantity
            return (
              <ListRow key={line.id}>
                <ListCell>
                  <strong>{line.productName}</strong>
                </ListCell>
                <ListCell>{line.sku || '—'}</ListCell>
                <ListCell>{line.lotCode || '—'}</ListCell>
                <ListCell>{lineBoxes(line.quantity, line)}</ListCell>
                {received && (
                  <ListCell className={short ? 'text-[#a08442]' : undefined}>
                    {line.receivedQuantity === null
                      ? '—'
                      : lineBoxes(line.receivedQuantity, line)}
                  </ListCell>
                )}
              </ListRow>
            )
          })}
        </ListBody>
      </ListTable>
    </ListPanel>
  )
}
