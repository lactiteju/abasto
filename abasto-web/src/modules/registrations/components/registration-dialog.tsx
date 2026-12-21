import { useState } from 'react'

import { CustomerButton } from '#/modules/customers/components/customer-button'
import { CustomerModal } from '#/modules/customers/components/customer-modal'
import {
  Field,
  TextArea,
  TextInput,
} from '#/modules/customers/forms/form-field'
import { storeAccessProblems } from '#/modules/customers/lib/store-access-text'
import { generateStorePassword } from '#/modules/customers/lib/store-password'
import { useReviewRegistration } from '#/modules/registrations/hooks/use-registrations'
import type { RegistrationRow } from '#/modules/registrations/lib/registration-inputs'

type Mode = 'review' | 'approve' | 'reject'

/** Detail of a request with the facade photo, plus approve (credentials) and reject (reason). */
export function RegistrationDialog({
  request,
  onClose,
}: {
  request: RegistrationRow
  onClose: () => void
}) {
  const { approve, reject, pending } = useReviewRegistration()
  const [mode, setMode] = useState<Mode>('review')
  const [customerName, setCustomerName] = useState(request.businessName)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState(() => generateStorePassword())
  const [reason, setReason] = useState('')
  const [problems, setProblems] = useState<Array<string>>([])
  const [issued, setIssued] = useState<{ username: string; password: string }>()

  async function submitApprove() {
    const found = storeAccessProblems({ username, password }, true)
    if (!customerName.trim()) found.push('Escribe el nombre del cliente.')
    setProblems(found)
    if (found.length) return
    const done = await approve({
      id: request.id,
      username: username.trim(),
      password,
      customerName: customerName.trim(),
    })
    if (done) {
      setIssued({
        username: done.data.username ?? username.trim(),
        password,
      })
    }
  }

  async function submitReject() {
    if (!reason.trim()) return setProblems(['Escribe el motivo del rechazo.'])
    setProblems([])
    if (await reject(request.id, reason)) onClose()
  }

  return (
    <CustomerModal
      title={request.businessName}
      description={`Solicitud para ${request.warehouseName}`}
      onClose={onClose}
    >
      {issued ? (
        <div
          role="status"
          className="grid gap-2 rounded-[10px] border border-[#cfe3d2] bg-[#f3faf4] px-[18px] py-4 text-[13px] text-[#2f4a36]"
        >
          <strong>Entrégale estos datos al cliente</strong>
          <p>
            Usuario: <span className="font-mono">{issued.username}</span>
          </p>
          <p>
            Contraseña: <span className="font-mono">{issued.password}</span>
          </p>
          <p className="text-[#5d7a64]">
            La contraseña se muestra sólo ahora; después no se puede consultar.
          </p>
          <CustomerButton onClick={onClose}>Listo</CustomerButton>
        </div>
      ) : (
        <div className="grid gap-4">
          <img
            src={request.photoUrl}
            alt={`Fachada de ${request.businessName}`}
            className="max-h-72 w-full rounded-lg border border-[#e8e1e3] object-cover"
          />
          <dl className="grid gap-1 text-[13px] text-[#37473c] sm:grid-cols-2">
            <div>
              <dt className="text-[#91757e]">Responsable</dt>
              <dd>{request.contactName}</dd>
            </div>
            <div>
              <dt className="text-[#91757e]">Teléfono / WhatsApp</dt>
              <dd>{request.phone}</dd>
            </div>
            <div>
              <dt className="text-[#91757e]">Correo</dt>
              <dd>{request.email}</dd>
            </div>
            <div>
              <dt className="text-[#91757e]">Dirección</dt>
              <dd>{request.address}</dd>
            </div>
          </dl>
          {mode === 'approve' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre del cliente" className="sm:col-span-2">
                <TextInput
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                />
              </Field>
              <Field label="Usuario">
                <TextInput
                  autoComplete="off"
                  autoCapitalize="none"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </Field>
              <Field label="Contraseña">
                <TextInput
                  autoComplete="off"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            </div>
          )}
          {mode === 'reject' && (
            <Field label="Motivo del rechazo">
              <TextArea
                value={reason}
                maxLength={300}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          )}
          {problems.length > 0 && (
            <ul role="alert" className="text-[13px] text-[#a1372e]">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            {mode === 'review' ? (
              <>
                <CustomerButton onClick={() => setMode('reject')}>
                  Rechazar
                </CustomerButton>
                <CustomerButton
                  tone="primary"
                  onClick={() => setMode('approve')}
                >
                  Aprobar
                </CustomerButton>
              </>
            ) : (
              <>
                <CustomerButton
                  disabled={pending}
                  onClick={() => {
                    setMode('review')
                    setProblems([])
                  }}
                >
                  Volver
                </CustomerButton>
                <CustomerButton
                  tone="primary"
                  disabled={pending}
                  onClick={() =>
                    void (mode === 'approve' ? submitApprove() : submitReject())
                  }
                >
                  {mode === 'approve'
                    ? 'Aprobar y crear acceso'
                    : 'Rechazar solicitud'}
                </CustomerButton>
              </>
            )}
          </div>
        </div>
      )}
    </CustomerModal>
  )
}
