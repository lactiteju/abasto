import { useState } from 'react'

import { RegistrationDialog } from '#/modules/registrations/components/registration-dialog'
import type { RegistrationRow } from '#/modules/registrations/lib/registration-inputs'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** Pending registration requests of the active warehouse; nothing when there are none. */
export function RegistrationsPanel({
  requests,
}: {
  requests: ReadonlyArray<RegistrationRow>
}) {
  const [openId, setOpenId] = useState<string>()
  const pending = requests.filter(({ status }) => status === 'Pendiente')
  const open = requests.find(({ id }) => id === openId)
  if (!pending.length) return null
  return (
    <section
      aria-label="Solicitudes de registro"
      className="my-5 grid gap-2 rounded-xl border border-[#f0dfb0] bg-[#fffaf0] p-4"
    >
      <h2 className="text-sm font-semibold text-[#503f45]">
        Solicitudes de registro ({pending.length})
      </h2>
      <ul className="grid gap-2">
        {pending.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#37473c]"
          >
            <span>
              <strong>{request.businessName}</strong> · {request.contactName} ·{' '}
              {request.phone}
              <span className="block text-[12px] text-[#91757e]">
                {dateFormat.format(new Date(request.createdAt))}
              </span>
            </span>
            <button
              type="button"
              className="rounded-lg border border-[#e8e1e3] px-3 py-1.5 text-[13px] font-semibold hover:bg-[#faf6f1]"
              onClick={() => setOpenId(request.id)}
            >
              Revisar
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <RegistrationDialog
          key={open.id}
          request={open}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </section>
  )
}
