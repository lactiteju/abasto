import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'

type CredentialsDialogProps = {
  title: string
  userName: string
  username: string
  password: string
  onClose: () => void
}

/** The password is shown only here, once: it is stored hashed and cannot be recovered. */
export function CredentialsDialog({
  title,
  userName,
  username,
  password,
  onClose,
}: CredentialsDialogProps) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `Acceso a Abasto\nUsuario: ${username}\nContraseña: ${password}`,
      )
      toast.success('Datos de acceso copiados.')
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo.')
    }
  }

  return (
    <InventoryDialog
      title={title}
      description={`Entrégale estos datos a ${userName}. La contraseña se muestra solo ahora; después no se puede consultar.`}
      onClose={onClose}
    >
      <div
        role="status"
        className="grid gap-2 rounded-[10px] border border-[#cfe3d2] bg-[#f3faf4] px-[18px] py-4 text-[13px] text-[#2f4a36]"
      >
        <p>
          Usuario: <span className="font-mono">{username}</span>
        </p>
        <p>
          Contraseña: <span className="font-mono">{password}</span>
        </p>
      </div>
      <DialogActions>
        <ActionButton type="button" onClick={() => void copy()}>
          <CopyIcon className="size-4" aria-hidden />
          Copiar datos de acceso
        </ActionButton>
        <ActionButton tone="primary" type="button" onClick={onClose}>
          Listo
        </ActionButton>
      </DialogActions>
    </InventoryDialog>
  )
}
