import { Link, useRouter } from '@tanstack/react-router'

import { StoreLoginForm } from '#/modules/store/components/store-login-form'

/**
 * Full-page login, kept for direct links and as the target of the in-store
 * login links before hydration; once hydrated they open the login sheet.
 */
export function StoreLoginPage({ redirectTo }: { redirectTo: string }) {
  const router = useRouter()

  return (
    <div className="mx-auto grid max-w-md gap-4 py-4 lg:py-10">
      <div className="st-door">
        <div className="bg-st-plum-tint px-6 py-6">
          <h1 className="text-[26px] leading-tight font-bold text-st-plum-ink">
            Entra para apartar
          </h1>
        </div>
        <div className="p-6 pt-5">
          <p className="mb-6 text-[15px] leading-snug text-st-muted">
            Tu cuenta te la da el almacén; aquí no hay registro. Si aún no
            tienes una, pídela cuando pases por tu pedido.
          </p>
          <StoreLoginForm onSignedIn={() => router.history.push(redirectTo)} />
        </div>
      </div>
      <Link
        to="/tienda"
        search={{}}
        className="st-btn st-btn--quiet justify-self-center"
      >
        Seguir viendo el catálogo
      </Link>
    </div>
  )
}
