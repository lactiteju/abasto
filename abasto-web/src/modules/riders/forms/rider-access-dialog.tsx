import { CopyIcon, KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { Field, FieldInput } from '#/modules/inventory/components/form-controls'
import { FormError } from '#/modules/inventory/components/info-blocks'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { storeAccessProblems } from '#/modules/customers/lib/store-access-text'
import { generateStorePassword } from '#/modules/customers/lib/store-password'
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
  rider: Rider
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

  async function copy(shown: Issued) {
    try {
      await navigator.clipboard.writeText(
        `Acceso a la app de reparto\nUsuario: ${shown.username}\nContraseña: ${shown.password}`,
      )
      toast.success('Datos de acceso copiados.')
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo.')
    }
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
          {issued && (
            <div
              role="status"
              className="grid gap-1 rounded-[10px] border border-[#cfe3d2] bg-[#f3faf4] px-4 py-3 text-[13px] text-[#2f4a36]"
            >
              <strong>Entrégale estos datos al repartidor</strong>
              <p>
                Usuario: <span className="font-mono">{issued.username}</span>
              </p>
              <p>
                Contraseña: <span className="font-mono">{issued.password}</span>
              </p>
              <p className="text-[#5d7a64]">
                La contraseña se muestra sólo ahora; después no se puede
                consultar.
              </p>
              <span className="mt-1 flex">
                <ActionButton type="button" onClick={() => void copy(issued)}>
                  <CopyIcon className="size-4" />
                  Copiar datos de acceso
                </ActionButton>
              </span>
            </div>
          )}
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
