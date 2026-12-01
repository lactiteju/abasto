import { useRouter } from '@tanstack/react-router'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { FormEvent } from 'react'

import {
  signInFallbackError as fallbackError,
  signInMessage as messageFor,
  signInWithIdentifier,
} from '#/modules/access/lib/sign-in'

type StoreLoginFormProps = {
  /** Runs after the session exists and the router has reloaded its data. */
  onSignedIn: () => void
}

/**
 * Username and password fields shared by the `/tienda/entrar` page and the
 * in-store login sheet. There is no sign-up: the owner hands out accounts.
 */
export function StoreLoginForm({ onSignedIn }: StoreLoginFormProps) {
  const router = useRouter()
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const identifier = String(form.get('identifier') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (!identifier) return setError('Escribe tu usuario o correo.')
    if (!password) return setError('Escribe tu contraseña.')

    setPending(true)
    setError(null)
    try {
      const { error: failure } = await signInWithIdentifier(
        identifier,
        password,
      )
      if (failure) return setError(messageFor(failure))
      await router.invalidate()
      onSignedIn()
    } catch {
      setError(fallbackError)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <div className="grid gap-2">
        <label htmlFor={`${id}-identifier`} className="st-card">
          Usuario
        </label>
        <input
          id={`${id}-identifier`}
          name="identifier"
          autoComplete="username"
          autoCapitalize="none"
          className="st-field"
        />
      </div>
      <div className="mt-4 grid gap-2">
        <label htmlFor={`${id}-password`} className="st-card">
          Contraseña
        </label>
        <div className="relative">
          <input
            id={`${id}-password`}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="st-field pr-12"
          />
          <button
            type="button"
            aria-label={
              showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
            }
            aria-pressed={showPassword}
            onClick={() => setShowPassword((shown) => !shown)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-st-ink-soft hover:text-st-ink"
          >
            {showPassword ? (
              <EyeOffIcon className="size-5" aria-hidden />
            ) : (
              <EyeIcon className="size-5" aria-hidden />
            )}
          </button>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-st-danger/30 bg-st-danger-tint p-3 text-sm font-medium text-st-danger"
        >
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={pending} className="st-btn mt-6 w-full">
        {pending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
