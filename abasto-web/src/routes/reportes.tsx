import { createFileRoute } from '@tanstack/react-router'

import { parseExecutiveSearch } from '#/modules/executive/lib/search'
import type { ExecutiveSearch } from '#/modules/executive/lib/search'
import { ManagerReportsPage } from '#/modules/reports/components/manager/manager-reports-page'
import { MonthlyResultsPage } from '#/modules/reports/components/monthly/monthly-results-page'
import { OwnerReportsPage } from '#/modules/reports/components/owner/owner-reports-page'
import { RiderWeeklyPage } from '#/modules/reports/components/rider-weekly/rider-weekly-page'
import { parseManagerReportsSearch } from '#/modules/reports/lib/manager-search'
import type { ManagerReportsSearch } from '#/modules/reports/lib/manager-search'
import { parseSalesReportSearch, withoutSalesReport } from '#/modules/reports/lib/sales-report-search'
import type { SalesReportSearch } from '#/modules/reports/lib/sales-report-search'
import { parseMonthlySearch } from '#/modules/reports/lib/monthly-search'
import type { MonthlySearch } from '#/modules/reports/lib/monthly-search'
import { loadManagerReports } from '#/modules/reports/server/load-manager-reports'
import { loadMonthlyResults } from '#/modules/reports/server/load-monthly-results'
import { parseRiderWeeklySearch } from '#/modules/reports/lib/rider-weekly-search'
import type { RiderWeeklySearch } from '#/modules/reports/lib/rider-weekly-search'
import { loadOwnerReports } from '#/modules/reports/server/load-owner-reports'
import {
  effectiveWarehouse,
  withExplicitWarehouse,
} from '#/modules/reports/lib/warehouse-filter'
import { loadRiderWeekly } from '#/modules/reports/server/load-rider-weekly'

/** The owner and manager views share one URL; each reads only its own keys. */
type ReportsSearch = ManagerReportsSearch &
  ExecutiveSearch &
  MonthlySearch &
  RiderWeeklySearch &
  SalesReportSearch

const parseReportsSearch = (raw: Record<string, unknown>): ReportsSearch => ({
  ...parseManagerReportsSearch(raw),
  ...parseExecutiveSearch(raw),
  ...parseMonthlySearch(raw),
  ...parseRiderWeeklySearch(raw),
  ...parseSalesReportSearch(raw),
})

export const Route = createFileRoute('/reportes')({
  validateSearch: parseReportsSearch,
  // The on-screen sales report loads itself; its keys must not reload the dashboard.
  loaderDeps: ({ search }) => withoutSalesReport(search),
  // One loader per view and role: a manager never reaches an owner server function.
  loader: async ({ context, deps: rawDeps }) => {
    // No ?almacen= follows the top bar's warehouse; `todos` means no filter.
    const deps = {
      ...rawDeps,
      almacen: effectiveWarehouse(
        rawDeps.almacen,
        context.warehouseNav?.selectedId,
      ),
    }
    if (deps.vista === 'resultados') {
      return {
        role: 'resultados',
        managed: context.user?.role !== 'owner',
        load: await loadMonthlyResults(deps),
      } as const
    }
    if (deps.vista === 'repartos') {
      return { role: 'repartos', load: await loadRiderWeekly(deps) } as const
    }
    return context.user?.role === 'owner'
      ? ({ role: 'owner', load: await loadOwnerReports(deps) } as const)
      : ({ role: 'manager', load: await loadManagerReports(deps) } as const)
  },
  component: ReportsRoute,
})

function ReportsRoute() {
  const data = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const { user, warehouseNav } = Route.useRouteContext()
  const rawSearch = Route.useSearch()
  const search: ReportsSearch = {
    ...rawSearch,
    almacen: effectiveWarehouse(rawSearch.almacen, warehouseNav?.selectedId),
  }
  const onSearch = (patch: Partial<ReportsSearch>) =>
    void navigate({
      search: (current) =>
        parseReportsSearch({ ...current, ...withExplicitWarehouse(patch) }),
    })
  if (data.role === 'resultados') {
    return (
      <MonthlyResultsPage
        load={data.load}
        search={search}
        onSearch={onSearch}
        userName={user?.name}
        managed={data.managed}
      />
    )
  }
  if (data.role === 'repartos') {
    return (
      <RiderWeeklyPage
        load={data.load}
        search={search}
        onSearch={onSearch}
        userName={user?.name}
      />
    )
  }
  return data.role === 'owner' ? (
    <OwnerReportsPage
      load={data.load}
      search={search}
      onSearch={onSearch}
      userName={user?.name}
    />
  ) : (
    <ManagerReportsPage
      load={data.load}
      search={search}
      onSearch={onSearch}
      userName={user?.name}
    />
  )
}
