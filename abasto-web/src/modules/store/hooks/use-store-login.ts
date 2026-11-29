import { createContext, useContext } from 'react'
import type { MouseEvent } from 'react'

type OpenLogin = (options?: { onSignedIn?: () => void }) => void

/** Provided by the store shell, which owns the login sheet. */
export const StoreLoginContext = createContext<OpenLogin | null>(null)

/**
 * Click handler for a `/tienda/entrar` link: opens the login sheet in place
 * instead of navigating. Without the shell (or with a modifier key, so the
 * page can still open in a new tab) the link navigates as usual.
 */
export function useStoreLogin() {
  const openLogin = useContext(StoreLoginContext)

  return (options?: { onSignedIn?: () => void }) =>
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (!openLogin) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      event.preventDefault()
      openLogin(options)
    }
}
