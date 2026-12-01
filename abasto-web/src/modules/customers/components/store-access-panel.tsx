import { CopyIcon, EyeIcon, EyeOffIcon, KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { CustomerButton } from '#/modules/customers/components/customer-button'
import { Field, TextInput } from '#/modules/customers/forms/form-field'
import {
  accessText,
  storeAccessProblems,
} from '#/modules/customers/lib/store-access-text'
import { generateStorePassword } from '#/modules/customers/lib/store-password'
import { useStoreAccess } from '#/modules/store/hooks/use-store-access'

import type { FormEvent } from 'react'

type Issued = { username: string; password: string }

/**
 * Owner-only block in the customer detail: creates the customer's store
 * account (there is no sign-up) or sets a new password, then shows the
 * credentials once so the owner can send them.
 */
export function StoreAccessPanel({ customerId }: { customerId: string }) {
  const { state, grant, changePassword, setDisabled, remove } =
    useStoreAccess(customerId)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [problems, setProblems] = useState<Array<string>>([])
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState<Issued>()
  const [confirming, setConfirming] = useState(false)

  if (state.status === 'loading') {
    return <p className="text-[13px] text-[#91757e]">Cargando acceso…</p>
  }
  if (state.status === 'error') {
    return <p className="text-[13px] text-[#a1372e]">{state.message}</p>
  }

  const access = state.access
  const current = access ? (access.username ?? access.email ?? '') : ''
  const hasAccess = access !== null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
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
    setVisible(false)
  }

  const copy = async (shown: Issued) => {
    try {
      await navigator.clipboard.writeText(
        accessText(shown.username, shown.password),
      )
      toast.success('Datos de acceso copiados.')
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo.')
    }
  }

  return (
    <div className="grid gap-3">
      {issued && (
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
          <div className="flex flex-wrap gap-3">
            <CustomerButton onClick={() => void copy(issued)}>
              <CopyIcon className="size-4" />
              Copiar datos de acceso
            </CustomerButton>
            <CustomerButton onClick={() => setIssued(undefined)}>
              Listo
            </CustomerButton>
          </div>
        </div>
      )}
      <form noValidate className="grid gap-3" onSubmit={submit}>
        <p className="text-[13px] text-[#91757e]">
          {hasAccess
            ? access.disabled
              ? `El acceso de ${current} está desactivado.`
              : `Entra a la tienda con el usuario ${current}.`
            : 'Sin acceso: crea su cuenta y entrégale el usuario y la contraseña.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {!hasAccess && (
            <Field label="Usuario">
              <TextInput
                autoComplete="off"
                autoCapitalize="none"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
          )}
          <Field label={hasAccess ? 'Nueva contraseña' : 'Contraseña'}>
            <div className="flex gap-2">
              <TextInput
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                className="min-w-0 flex-1"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                aria-label={
                  visible ? 'Ocultar contraseña' : 'Mostrar contraseña'
                }
                aria-pressed={visible}
                className="inline-flex size-[43px] shrink-0 items-center justify-center rounded-lg border border-[#e8e1e3] bg-white text-[#826c73] hover:bg-[#faf6f1]"
                onClick={() => setVisible((shown) => !shown)}
              >
                {visible ? (
                  <EyeOffIcon className="size-4" />
                ) : (
                  <EyeIcon className="size-4" />
                )}
              </button>
            </div>
          </Field>
        </div>
        {problems.length > 0 && (
          <p role="alert" className="text-[13px] text-[#a1372e]">
            {problems.join(' ')}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <CustomerButton
            type="button"
            onClick={() => {
              setPassword(generateStorePassword())
              setVisible(true)
              setProblems([])
            }}
          >
            <KeyRoundIcon className="size-4" />
            Generar contraseña
          </CustomerButton>
          <CustomerButton type="submit" tone="primary" disabled={busy}>
            {hasAccess ? 'Restablecer contraseña' : 'Dar acceso a la tienda'}
          </CustomerButton>
          {hasAccess && (
            <>
              <CustomerButton
                type="button"
                onClick={() => void setDisabled(!access.disabled)}
              >
                {access.disabled ? 'Reactivar acceso' : 'Desactivar acceso'}
              </CustomerButton>
              <CustomerButton type="button" onClick={() => setConfirming(true)}>
                Eliminar acceso
              </CustomerButton>
            </>
          )}
        </div>
      </form>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar el acceso a la tienda?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El cliente ya no podrá entrar. Si el acceso tiene historial no se
              puede eliminar; en ese caso desactívalo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Conservar acceso</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              action={() => void remove()}
            >
              Eliminar acceso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
