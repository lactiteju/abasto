import { useState } from 'react'

import { ActionButton } from '#/modules/counter/components/action-button'
import { CounterDialog } from '#/modules/counter/components/counter-dialog'
import {
  Field,
  FieldSelect,
  FieldTextarea,
} from '#/modules/counter/components/form-controls'
import { useResolveIncident } from '#/modules/incidents/hooks/use-incidents'
import type { IncidentRow } from '#/modules/incidents/lib/incident-inputs'

type Resolution = 'Reposición' | 'Solo registro'

/** Evidence photo and details of an incident, resolved with Reposición or Solo registro. */
export function IncidentDialog({
  incident,
  onClose,
}: {
  incident: IncidentRow
  onClose: () => void
}) {
  const { resolve, pending } = useResolveIncident()
  const [resolution, setResolution] = useState<Resolution>('Reposición')
  const [note, setNote] = useState('')

  return (
    <CounterDialog
      title={`${incident.type}: ${incident.productName}`}
      description={`Reportado por ${incident.customerName}`}
      onClose={onClose}
    >
      <div className="grid gap-4">
        <img
          src={incident.photoUrl}
          alt={`Evidencia de ${incident.productName}`}
          className="max-h-72 w-full rounded-lg border border-[#e8e1e3] object-contain"
        />
        <dl className="grid gap-1 text-[13px] text-[#37473c] sm:grid-cols-2">
          <div>
            <dt className="text-[#91757e]">Producto</dt>
            <dd>
              {incident.productName} ({incident.presentationName})
            </dd>
          </div>
          <div>
            <dt className="text-[#91757e]">Cantidad afectada</dt>
            <dd>{incident.quantity}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#91757e]">Comentario del cliente</dt>
            <dd>{incident.description || 'Sin comentario'}</dd>
          </div>
        </dl>
        <Field
          label="Resolución"
          hint="Reposición no mueve inventario: ajusta el stock a mano en el almacén."
        >
          <FieldSelect
            value={resolution}
            onChange={(event) =>
              setResolution(event.target.value as Resolution)
            }
          >
            <option value="Reposición">Reposición</option>
            <option value="Solo registro">
              Solo registro (se arregla en persona)
            </option>
          </FieldSelect>
        </Field>
        <Field label="Nota (la ve el cliente)">
          <FieldTextarea
            value={note}
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-3">
          <ActionButton onClick={onClose}>Cancelar</ActionButton>
          <ActionButton
            tone="primary"
            disabled={pending}
            onClick={() =>
              void resolve(incident.id, resolution, note).then(
                (done) => done && onClose(),
              )
            }
          >
            Marcar como resuelta
          </ActionButton>
        </div>
      </div>
    </CounterDialog>
  )
}
