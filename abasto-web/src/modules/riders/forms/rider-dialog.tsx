import { KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'

import { storeAccessProblems } from '#/modules/customers/lib/store-access-text'
import { generateStorePassword } from '#/modules/customers/lib/store-password'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { Field, FieldInput } from '#/modules/inventory/components/form-controls'
import {
  FormError,
  WarningInline,
} from '#/modules/inventory/components/info-blocks'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { RiderCredentials } from '#/modules/riders/components/rider-credentials'
import { useRiderActions } from '#/modules/riders/hooks/use-rider-actions'
import { renameWarning } from '#/modules/riders/lib/rider-copy'
import type { Rider } from '#/modules/riders/services/riders'

type RiderDialogProps = {
  warehouseId: string
  /** The rider being edited; absent when registering a new one. */
  rider?: Pick<Rider, 'id' | 'name' | 'phone'>
  onClose: () => void
}

/** Registers a rider with their app account, or edits name and phone. */
export function RiderDialog({ warehouseId, rider, onClose }: RiderDialogProps) {
  const actions = useRiderActions()
  const [name, setName] = useState(rider?.name ?? '')
  const [phone, setPhone] = useState(rider?.phone ?? '')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [problems, setProblems] = useState<Array<string>>([])
  const [issued, setIssued] = useState<{ username: string; password: string }>()

  async function submit() {
    const found = [
      ...(name.trim() ? [] : ['Escribe el nombre del repartidor.']),
      ...(rider ? [] : storeAccessProblems({ username, password }, true)),
    ]
    setProblems(found)
    if (found.length) return
    if (rider) {
      const saved = await actions.updateRider({
        riderId: rider.id,
        name,
        phone,
      })
      if (saved) onClose()
      return
    }
    const created = await actions.registerRider({
      warehouseId,
      name,
      phone,
      username,
      password,
    })
    if (created) {
      setIssued({ username: created.data.username ?? username, password })
    }
  }

  return (
    <InventoryDialog
      title={rider ? 'Editar repartidor' : 'Nuevo repartidor'}
      description={
        rider
          ? 'Nombre y teléfono del repartidor.'
          : 'Registra al repartidor con el usuario y la contraseña para entrar a la app de reparto.'
      }
      onClose={onClose}
    >
      {issued ? (
        <>
          <RiderCredentials {...issued} />
          <DialogActions className="justify-end">
            <ActionButton type="button" onClick={onClose}>
              Cerrar
            </ActionButton>
          </DialogActions>
        </>
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Field label="Nombre">
            <FieldInput
              autoFocus
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Teléfono (opcional)" hint="10 dígitos.">
            <FieldInput
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </Field>
          {!rider && (
            <>
              <Field label="Usuario">
                <FieldInput
                  autoComplete="off"
                  autoCapitalize="none"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </Field>
              <Field label="Contraseña">
                <FieldInput
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            </>
          )}
          {rider && name.trim() !== rider.name && (
            <WarningInline>{renameWarning(rider.name)}</WarningInline>
          )}
          {problems.length > 0 && <FormError>{problems.join(' ')}</FormError>}
          <DialogActions>
            {!rider && (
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
            )}
            <ActionButton type="button" onClick={onClose}>
              Cancelar
            </ActionButton>
            <ActionButton
              tone="primary"
              type="submit"
              disabled={actions.pending}
            >
              {rider ? 'Guardar cambios' : 'Registrar repartidor'}
            </ActionButton>
          </DialogActions>
        </form>
      )}
    </InventoryDialog>
  )
}
