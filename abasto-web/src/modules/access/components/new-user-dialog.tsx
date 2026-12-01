import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { CredentialsDialog } from '#/modules/access/components/credentials-dialog'
import { PasswordInput } from '#/modules/access/components/password-input'
import { useUserActions } from '#/modules/access/hooks/use-user-actions'
import { newUserProblems } from '#/modules/access/lib/new-user'

const minPasswordLength = 8

export const primaryButtonClass =
  'h-auto min-h-[44px] gap-[9px] rounded-[9px] bg-primary px-[17px] py-2.5 text-sm font-[650] text-brand-ink hover:bg-brand-hover disabled:opacity-45'

type Issued = { name: string; username: string; password: string }

export function NewUserDialog() {
  const { createUser, pending } = useUserActions()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [issued, setIssued] = useState<Issued | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '')
    const fields = {
      name: field('name'),
      username: field('username'),
      password,
    }
    // Report every missing field at once, before any request.
    const problems = newUserProblems(fields, minPasswordLength)
    if (problems.length) return setError(problems.join(' '))
    setError(null)
    const created = await createUser(fields)
    if (!created) return
    setOpen(false)
    setPassword('')
    setIssued({
      name: created.data.name,
      username: created.data.username ?? fields.username,
      password: fields.password,
    })
  }

  function onOpenChange(next: boolean) {
    setOpen(next)
    setError(null)
    if (!next) setPassword('')
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="ghost" className={primaryButtonClass}>
            <Plus size={17} aria-hidden />
            Nuevo usuario
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-[calc(100vw-24px)] rounded-2xl bg-white p-[23px] md:max-w-[430px] md:p-[29px]">
          <DialogHeader>
            <DialogTitle>Nuevo usuario</DialogTitle>
            <DialogDescription>
              Crea la cuenta y después asígnale los almacenes que operará.
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            onSubmit={(event) => void submit(event)}
            className="grid gap-4"
          >
            <div className="grid gap-2">
              <Label htmlFor="user-name">Nombre</Label>
              <Input id="user-name" name="name" autoComplete="off" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-username">Usuario</Label>
              <Input
                id="user-username"
                name="username"
                autoComplete="off"
                autoCapitalize="none"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-password">Contraseña inicial</Label>
              <PasswordInput
                id="user-password"
                value={password}
                onChange={setPassword}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              variant="ghost"
              disabled={pending}
              className={primaryButtonClass}
            >
              {pending ? 'Guardando…' : 'Crear usuario'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      {issued ? (
        <CredentialsDialog
          title="Usuario creado"
          userName={issued.name}
          username={issued.username}
          password={issued.password}
          onClose={() => setIssued(null)}
        />
      ) : null}
    </>
  )
}
