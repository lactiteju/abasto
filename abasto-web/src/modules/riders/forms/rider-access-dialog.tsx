import { KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { Field, FieldInput } from '#/modules/inventory/components/form-controls'
import { FormError } from '#/modules/inventory/components/info-blocks'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { storeAccessProblems } from '#/modules/customers/lib/store-access-text'
import { generateStorePassword } from '#/modules/customers/lib/store-password'
import { RiderCredentials } from '#/modules/riders/components/rider-credentials'
import { useRiderAccess } from '#/modules/riders/hooks/use-rider-access'
import type { Rider } from '#/modules/riders/services/riders'

type Issued = { username: string; password: string }

/**
 * Creates the rider's app account (username + password) or sets a new
 * password, then shows the credentials once so they can be handed over.
 */
export function RiderAccessDialog({
  rider,
  onClose,
}: {
  rider: Pick<Rider, 'id' | 'name'>
  onClose: () => void
}) {
  const { state, grant, changePassword } = useRiderAccess(rider.id)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [problems, setProblems] = useState<Array<string>>([])
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState<Issued>()

  const access = state.status === 'ready' ? state.access : null
  const hasAccess = access !== null
  const current = access ? (access.username ?? access.email ?? '') : ''

  async function submit() {
    const found = storeAccessProblems({ username, password }, !hasAccess)
    setProblems(found)
    if (found.length) return
    setBusy(true)
    const done = hasAccess
      ? await changePassword(password)
      : await grant(username.trim(), password)
    setBusy(false)
    if (!done) return
    setIssued({
      username: hasAccess ? current : username.trim().toLowerCase(),
      password,
    })
    setPassword('')
    setUsername('')
  }

  return (
    <InventoryDialog
      title={`Acceso a la app · ${rider.name}`}
      description="Con este usuario y contraseña el repartidor entra a la app de reparto. Solo ve sus propios recorridos."
      onClose={onClose}
    >
      {state.status === 'loading' && (
        <p className="text-sm text-[#907e84]">Cargando acceso…</p>
      )}
      {state.status === 'error' && <FormError>{state.message}</FormError>}
      {state.status === 'ready' && (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          {issued && <RiderCredentials {...issued} />}
          <p className="text-[13px] text-[#91757e]">
            {hasAccess
              ? access.disabled
                ? `El acceso de ${current} está desactivado.`
                : `Entra a la app con el usuario ${current}.`
              : 'Sin acceso: crea su cuenta y entrégale el usuario y la contraseña.'}
          </p>
          {!hasAccess && (
            <Field label="Usuario">
              <FieldInput
                autoComplete="off"
                autoCapitalize="none"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
          )}
          <Field label={hasAccess ? 'Nueva contraseña' : 'Contraseña'}>
            <FieldInput
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          {problems.length > 0 && <FormError>{problems.join(' ')}</FormError>}
          <DialogActions>
            <ActionButton
              type="button"
              onClick={() => {
                setPassword(generateStorePassword())
                setProblems([])
              }}
            >
              <KeyRoundIcon className="size-4" />
              Generar contraseña
            </ActionButton>
            <ActionButton type="button" onClick={onClose}>
              Cerrar
            </ActionButton>
            <ActionButton tone="primary" type="submit" disabled={busy}>
              {hasAccess ? 'Restablecer contraseña' : 'Dar acceso a la app'}
            </ActionButton>
          </DialogActions>
        </form>
      )}
    </InventoryDialog>
  )
}
