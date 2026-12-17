import { useLocation, useRouter } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { SidebarTrigger } from '#/components/ui/sidebar'
import { navItemForPath } from '#/config/navigation'
import { authClient } from '#/lib/auth-client'
import { WarehouseSwitcher } from '#/modules/warehouses/components/warehouse-switcher'
import type { WarehouseNav } from '#/modules/warehouses/types/warehouse-nav'
import type { SessionUser } from '#/modules/access/lib/session-user'

export function AppTopbar({
  user,
  warehouseNav,
}: {
  user: SessionUser
  warehouseNav?: WarehouseNav | null
}) {
  const router = useRouter()
  const pathname = useLocation({ select: (location) => location.pathname })
  const current = navItemForPath(pathname)

  return (
    <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-topbar-border bg-white px-5 md:h-[77px] md:px-[26px] wide:px-[38px]">
      <div className="flex items-center gap-[7px] text-xs text-crumb md:gap-3">
        <SidebarTrigger className="-ml-1.5 text-crumb" />
        <strong
          key={current?.label}
          data-enter="fade"
          className="font-[550] text-crumb-strong md:hidden"
        >
          {current?.label ?? ''}
        </strong>
        {warehouseNav && user.role !== 'customer' && (
          <WarehouseSwitcher nav={warehouseNav} />
        )}
      </div>

      <div className="flex items-center gap-2.5 tablet:gap-4">
        <div className="hidden tablet:block">
          <strong className="block text-xs font-[650]">{user.name}</strong>
          <span className="mt-1 block text-xs text-[#a08f95]">
            {user.roleLabel}
          </span>
        </div>
        <span
          aria-hidden
          className="grid size-[31px] place-items-center rounded-full border-[3px] border-white bg-avatar-bg text-xs font-[750] text-avatar shadow-[0_0_0_1px_#e7e1e3] md:size-9"
        >
          {user.initials}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          onClick={() => {
            void authClient.signOut().then(() => router.invalidate())
          }}
          className="rounded-full text-crumb hover:bg-[#faf6f1]"
        >
          <LogOut size={17} />
        </Button>
      </div>
    </header>
  )
}
