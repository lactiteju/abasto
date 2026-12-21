import { useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { ClientError, genericErrorMessage, unwrap } from '#/lib/boundary'
import {
  grantRiderAccessFn,
  riderAccessFn,
  riderAccessPasswordFn,
} from '#/modules/riders/server/rider-access'
import type { RiderAccess } from '#/modules/riders/services/rider-access'

const messageOf = (failure: unknown) =>
  failure instanceof ClientError ? failure.message : genericErrorMessage

export type RiderAccessState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; access: RiderAccess | null }

/** Owner/manager view of a rider's app account: load, grant, reset password. */
export function useRiderAccess(riderId: string) {
  const router = useRouter()
  const [state, setState] = useState<RiderAccessState>({ status: 'loading' })

  const load = useCallback(async () => {
    try {
      const access = unwrap(await riderAccessFn({ data: { riderId } }))
      setState({ status: 'ready', access })
    } catch (failure) {
      setState({ status: 'error', message: messageOf(failure) })
    }
  }, [riderId])

  useEffect(() => {
    void load()
  }, [load])

  const grant = async (username: string, password: string) => {
    try {
      unwrap(
        await grantRiderAccessFn({ data: { riderId, username, password } }),
      )
      await load()
      await router.invalidate()
      toast.success('Acceso a la app creado.')
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  const changePassword = async (password: string) => {
    try {
      unwrap(await riderAccessPasswordFn({ data: { riderId, password } }))
      toast.success('Contraseña actualizada. Se cerraron sus sesiones.')
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  return { state, grant, changePassword }
}
