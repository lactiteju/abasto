import { useState } from 'react'

import { IncidentDialog } from '#/modules/incidents/components/incident-dialog'
import { ActionButton } from '#/modules/counter/components/action-button'
import type { IncidentRow } from '#/modules/incidents/lib/incident-inputs'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** Open incidents of the active warehouse; nothing when there are none. */
export function IncidentsPanel({
  incidents,
}: {
  incidents: ReadonlyArray<IncidentRow>
}) {
  const [openId, setOpenId] = useState<string>()
  const open = incidents.filter(({ status }) => status === 'Abierta')
  const selected = open.find(({ id }) => id === openId)
  if (!open.length) return null
  return (
    <section
      aria-label="Incidencias abiertas"
      className="mb-4 grid gap-2 rounded-xl border border-[#f0dfb0] bg-[#fffaf0] p-4"
    >
      <h2 className="text-sm font-semibold text-[#503f45]">
        Incidencias abiertas ({open.length})
      </h2>
      <ul className="grid gap-2">
        {open.map((incident) => (
          <li
            key={incident.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#37473c]"
          >
            <span className="flex items-center gap-3">
              <img
                src={incident.photoUrl}
                alt=""
                className="size-10 rounded-md object-cover"
              />
              <span>
                <strong>{incident.type}</strong> · {incident.quantity} ×{' '}
                {incident.productName} ({incident.presentationName})
                <span className="block text-[12px] text-[#91757e]">
                  {incident.customerName} ·{' '}
                  {dateFormat.format(new Date(incident.createdAt))}
                </span>
              </span>
            </span>
            <ActionButton onClick={() => setOpenId(incident.id)}>
              Revisar
            </ActionButton>
          </li>
        ))}
      </ul>
      {selected && (
        <IncidentDialog
          key={selected.id}
          incident={selected}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </section>
  )
}
