import { useState } from 'react'
import type { FormEvent } from 'react'

import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { usernameProblem } from '#/modules/access/lib/username'

type EditUserDialogProps = {
  name: string
  username: string | null
  pending: boolean
  onSave: (fields: { name: string; username: string }) => void
  onClose: () => void
}

/** Edits a staff member's name and sign-in username. */
export function EditUserDialog({
  name,
  username,
  pending,
  onSave,
  onClose,
}: EditUserDialogProps) {
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const fields = {
      name: String(form.get('name') ?? ''),
      username: String(form.get('username') ?? ''),
    }
    const problems = [
      fields.name.trim() ? null : 'Escribe el nombre.',
      usernameProblem(fields.username),
    ].filter((problem) => problem !== null)
    if (problems.length) return setError(problems.join(' '))
    setError(null)
    onSave(fields)
  }

  return (
    <InventoryDialog
      title={`Editar a ${name}`}
      description="Cambiar el usuario cambia cómo entra a la aplicación."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="edit-user-name">Nombre</Label>
          <Input
            id="edit-user-name"
            name="name"
            defaultValue={name}
            autoComplete="off"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="edit-user-username">Usuario</Label>
          <Input
            id="edit-user-username"
            name="username"
            defaultValue={username ?? ''}
            autoComplete="off"
            autoCapitalize="none"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogActions>
          <ActionButton type="button" onClick={onClose}>
            Cancelar
          </ActionButton>
          <ActionButton tone="primary" type="submit" disabled={pending}>
            Guardar cambios
          </ActionButton>
        </DialogActions>
      </form>
    </InventoryDialog>
  )
}
