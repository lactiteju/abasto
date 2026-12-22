import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { ActionButton } from '#/modules/inventory/components/action-button'

/** The rider's app sign-in, shown once so it can be handed over. */
export function RiderCredentials({
  username,
  password,
}: {
  username: string
  password: string
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `Acceso a la app de reparto\nUsuario: ${username}\nContraseña: ${password}`,
      )
      toast.success('Datos de acceso copiados.')
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo.')
    }
  }

  return (
    <div
      role="status"
      className="grid gap-1 rounded-[10px] border border-[#cfe3d2] bg-[#f3faf4] px-4 py-3 text-[13px] text-[#2f4a36]"
    >
      <strong>Entrégale estos datos al repartidor</strong>
      <p>
        Usuario: <span className="font-mono">{username}</span>
      </p>
      <p>
        Contraseña: <span className="font-mono">{password}</span>
      </p>
      <p className="text-[#5d7a64]">
        La contraseña se muestra sólo ahora; después no se puede consultar.
      </p>
      <span className="mt-1 flex">
        <ActionButton type="button" onClick={() => void copy()}>
          <CopyIcon className="size-4" />
          Copiar datos de acceso
        </ActionButton>
      </span>
    </div>
  )
}
