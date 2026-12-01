import { useState } from 'react'
import type { FormEvent } from 'react'

import { Label } from '#/components/ui/label'
import { PasswordInput } from '#/modules/access/components/password-input'
import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'

const minPasswordLength = 8

type ResetPasswordDialogProps = {
  userName: string
  pending: boolean
  onSave: (password: string) => void
  onClose: () => void
}

/** Sets a new password; the caller then shows it once and signs the user out. */
export function ResetPasswordDialog({
  userName,
  pending,
  onSave,
  onClose,
}: ResetPasswordDialogProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.length < minPasswordLength) {
      return setError(
        `Escribe la contraseña (mínimo ${minPasswordLength} caracteres).`,
      )
    }
    setError(null)
    onSave(password)
  }

  return (
    <InventoryDialog
      title={`Restablecer contraseña de ${userName}`}
      description="Se cerrarán todas sus sesiones y deberá entrar con la nueva contraseña."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="reset-password">Nueva contraseña</Label>
          <PasswordInput
            id="reset-password"
            value={password}
            onChange={setPassword}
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
            Restablecer contraseña
          </ActionButton>
        </DialogActions>
      </form>
    </InventoryDialog>
  )
}
