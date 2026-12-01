import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { ClientError, genericErrorMessage, unwrap } from '#/lib/boundary'
import type { StoreAccess } from '#/modules/store/services/store-access'
import {
  deleteStoreAccessFn,
  grantStoreAccessFn,
  storeAccessDisabledFn,
  storeAccessFn,
  storeAccessPasswordFn,
} from '#/modules/store/server/store-access'

const messageOf = (failure: unknown) =>
  failure instanceof ClientError ? failure.message : genericErrorMessage

export type StoreAccessState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; access: StoreAccess | null }

/** Owner view of a customer's store account: load, grant, change password. */
export function useStoreAccess(customerId: string) {
  const [state, setState] = useState<StoreAccessState>({ status: 'loading' })

  const load = useCallback(async () => {
    try {
      const access = unwrap(await storeAccessFn({ data: { customerId } }))
      setState({ status: 'ready', access })
    } catch (failure) {
      setState({ status: 'error', message: messageOf(failure) })
    }
  }, [customerId])

  useEffect(() => {
    void load()
  }, [load])

  const grant = async (username: string, password: string) => {
    try {
      unwrap(
        await grantStoreAccessFn({ data: { customerId, username, password } }),
      )
      await load()
      toast.success('Acceso a la tienda creado.')
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  const changePassword = async (password: string) => {
    try {
      unwrap(await storeAccessPasswordFn({ data: { customerId, password } }))
      toast.success('Contraseña actualizada. Se cerraron sus sesiones.')
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  const setDisabled = async (disabled: boolean) => {
    try {
      unwrap(await storeAccessDisabledFn({ data: { customerId, disabled } }))
      await load()
      toast.success(
        disabled
          ? 'Acceso desactivado. Se cerraron sus sesiones.'
          : 'Acceso reactivado.',
      )
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  const remove = async () => {
    try {
      unwrap(await deleteStoreAccessFn({ data: { customerId } }))
      await load()
      toast.success('Acceso a la tienda eliminado.')
      return true
    } catch (failure) {
      toast.error(messageOf(failure))
      return false
    }
  }

  return { state, grant, changePassword, setDisabled, remove }
}
