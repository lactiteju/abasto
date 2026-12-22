import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  redirect,
  useLocation,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'

import TanStackQueryDevtools from '../integrations/tanstack-query/devtools'

import { loadRootSession } from '#/components/layout/root-session'
import { AppShell } from '#/components/layout/app-shell'
import { RoutePending } from '#/components/layout/route-pending'
import {
  decideRouteAccess,
  isStorePath,
} from '#/modules/access/lib/route-access'
import { getSessionUser } from '#/modules/access/server/session'
import { activeWarehouseFn } from '#/modules/warehouses/server/active-warehouse'
import type { WarehouseNav } from '#/modules/warehouses/types/warehouse-nav'
import { workspace } from '#/config/workspace'
import { getBusinessFn } from '#/modules/business/server/business'
import { Toaster } from '#/components/ui/sonner'
import { TooltipProvider } from '#/components/ui/tooltip'

import appCss from '../styles.css?url'

import type { QueryClient } from '@tanstack/react-query'

interface MyRouterContext {
  queryClient: QueryClient
}

/** `?almacen=` of the URL being loaded, if any. */
function requestedWarehouse(search: unknown): string | undefined {
  const value = (search as { almacen?: unknown } | undefined)?.almacen
  // `todos` is the reports' "no filter" value, not a warehouse.
  return typeof value === 'string' && value !== '' && value !== 'todos'
    ? value
    : undefined
}

/** Topbar warehouse selector data; the shell must still render if it fails. */
async function loadWarehouseNav(
  requested?: string,
): Promise<WarehouseNav | null> {
  try {
    const result = await activeWarehouseFn({ data: { requested } })
    return result.ok ? result.data : null
  } catch {
    return null
  }
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  beforeLoad: async ({ location }) => {
    const requested = requestedWarehouse(location.search)
    const { user, business, warehouseNav } = await loadRootSession(async () => {
      const [sessionUser, businessInfo, nav] = await Promise.all([
        getSessionUser(),
        // Loaded once for the whole app; a failed read must not take the app down.
        getBusinessFn().then(
          (result) => (result.ok ? result.data : { ...workspace.business }),
          () => ({ ...workspace.business }),
        ),
        loadWarehouseNav(requested),
      ])
      return { user: sessionUser, business: businessInfo, warehouseNav: nav }
    })
    // A deep link (?almacen=) changes the active warehouse: the cached nav is stale.
    const nav =
      requested && warehouseNav?.selectedId !== requested
        ? await loadWarehouseNav(requested)
        : warehouseNav
    const access = decideRouteAccess(user?.role ?? null, location.pathname)
    if (access.kind === 'redirect') {
      if (access.to === '/login') {
        throw redirect({
          to: '/login',
          search: { redirect: access.keepTarget ? location.href : undefined },
        })
      }
      throw redirect({ to: access.to })
    }
    return { user, business, warehouseNav: nav }
  },
  head: ({ match }) => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'Operación mayorista · Tejulacteos',
      },
      {
        name: 'description',
        content: `${match.context.business.name}: etiquetas por lote, promociones con margen, mostrador, caja, reportes de mermas e importación CSV`,
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/favicon.svg',
      },
      {
        rel: 'apple-touch-icon',
        href: '/apple-touch-icon.png',
      },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
})

/** Login and the customer store render bare; staff pages sit inside the shell. */
function RootLayout() {
  const { user, warehouseNav } = Route.useRouteContext()
  const pathname = useLocation({ select: (location) => location.pathname })
  if (!user || pathname === '/login' || isStorePath(pathname)) {
    return (
      <RoutePending>
        <Outlet />
      </RoutePending>
    )
  }
  return (
    <AppShell user={user} warehouseNav={warehouseNav}>
      <RoutePending>
        <Outlet />
      </RoutePending>
    </AppShell>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <head>
        <HeadContent />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-right" richColors />
        <TanStackDevtools
          config={{
            position: 'bottom-right',
          }}
          plugins={[
            {
              name: 'Tanstack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
            TanStackQueryDevtools,
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}
