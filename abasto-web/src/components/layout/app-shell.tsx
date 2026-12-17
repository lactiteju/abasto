import type { CSSProperties, ReactNode } from 'react'

import type { SessionUser } from '#/modules/access/lib/session-user'
import { AppFooter } from '#/components/layout/app-footer'
import { NavigationProgress } from '#/components/layout/navigation-progress'
import { AppSidebar } from '#/components/layout/app-sidebar'
import { AppTopbar } from '#/components/layout/app-topbar'
import type { WarehouseNav } from '#/modules/warehouses/types/warehouse-nav'
import { SidebarInset, SidebarProvider } from '#/components/ui/sidebar'

const sidebarWidth = {
  '--sidebar-width': '15.125rem',
  '--sidebar-width-icon': '4.75rem',
} as CSSProperties

export function AppShell({
  user,
  warehouseNav,
  children,
}: {
  user: SessionUser
  warehouseNav?: WarehouseNav | null
  children: ReactNode
}) {
  return (
    <SidebarProvider style={sidebarWidth}>
      <NavigationProgress />
      <AppSidebar user={user} />
      <SidebarInset className="min-w-0 bg-background">
        <AppTopbar user={user} warehouseNav={warehouseNav} />
        <div className="[view-transition-name:page] mx-auto w-full max-w-[1640px] flex-1 px-3.5 py-[23px] phone:px-5 phone:pt-[25px] phone:pb-5 md:px-[26px] md:pt-[29px] wide:px-[38px] wide:pt-9 wide:pb-[22px]">
          {children}
        </div>
        <AppFooter />
      </SidebarInset>
    </SidebarProvider>
  )
}
