import { useState } from 'react'

import { useBusiness } from '#/modules/business/hooks/use-business'
import { unwrap } from '#/lib/boundary'
import { metricsOf } from '#/modules/executive/lib/profitability'
import { executivePeriodOf } from '#/modules/executive/lib/search'
import { businessDate } from '#/modules/orders/services/clock'
import { ManagerBreakdown } from '#/modules/reports/components/manager/manager-breakdown'
import { ManagerAttention } from '#/modules/reports/components/manager/manager-attention'
import {
  OpenCash,
  PendingOrders,
} from '#/modules/reports/components/manager/warehouse-today'
import { DashboardLayout } from '#/modules/reports/components/dashboard-layout'
import { ReportsHeader } from '#/modules/reports/components/reports-header'
import { DailySalesChart } from '#/modules/reports/components/owner/daily-sales-chart'
import { ControlSummary } from '#/modules/reports/components/owner/control-summary'
import { downloadRangeExcel } from '#/modules/reports/components/monthly/monthly-excel-download'
import { downloadSupplierExcel } from '#/modules/reports/components/owner/supplier-excel-download'
import { monthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import { DownloadMenu } from '#/modules/reports/components/owner/download-menu'
import type { ExcelKind } from '#/modules/reports/components/owner/download-menu'
import { OwnerToolbar } from '#/modules/reports/components/owner/owner-toolbar'
import { PeriodKpis } from '#/modules/reports/components/owner/period-kpis'
import { SalesReportDialog } from '#/modules/reports/components/sales-report/sales-report-dialog'
import { SalesReportSection } from '#/modules/reports/components/sales-report/sales-report-section'
import { ReportEmpty } from '#/modules/reports/components/report-empty'
import type { MonthlySearch } from '#/modules/reports/lib/monthly-search'
import { downloadText, salesCsv } from '#/modules/reports/lib/csv'
import type { ManagerReportsSearch } from '#/modules/reports/lib/manager-search'
import { dailySeries } from '#/modules/reports/lib/owner-series'
import {
  chartDays,
  comparisonNoun,
  periodHeading,
} from '#/modules/reports/lib/owner-view'
import {
  closedSalesSearch,
  prefillSalesForm,
  salesReportInputOf,
  searchOfSalesForm,
} from '#/modules/reports/lib/sales-report-search'
import type { SalesReportSearch } from '#/modules/reports/lib/sales-report-search'
import { pdfChoices } from '#/modules/reports/lib/pdf-choices'
import type { PdfChoice } from '#/modules/reports/lib/pdf-choices'
import { buildManagerPdfReport } from '#/modules/reports/lib/pdf-report'
import { excelRange, longRangeLabel } from '#/modules/reports/lib/period'
import { managerDashboardFn } from '#/modules/reports/server/manager-reports'
import type { ManagerReportsLoad } from '#/modules/reports/server/load-manager-reports'
import type { ManagerDashboard } from '#/modules/reports/types/manager-dashboard'
import type { PeriodPreset } from '#/modules/reports/types/reports'

type ManagerReportsPageProps = {
  load: ManagerReportsLoad
  search: ManagerReportsSearch & SalesReportSearch
  /** Merges a change into the URL. */
  onSearch: (
    patch: Partial<ManagerReportsSearch & MonthlySearch & SalesReportSearch>,
  ) => void
  /** Who is signed in; printed on the PDF reports. */
  userName?: string
}

/**
 * Reports of one warehouse the manager runs: the chosen period in one flow,
 * with the warehouse right now beside the chart and the breakdown.
 */
export function ManagerReportsPage({
  load,
  search,
  onSearch,
  userName,
}: ManagerReportsPageProps) {
  const business = useBusiness()
  const [salesDialog, setSalesDialog] = useState(false)
  if (!load.allowed) {
    return (
      <ReportEmpty>
        Los reportes son para el dueño y los encargados de almacén.
      </ReportEmpty>
    )
  }
  const { dashboard } = load
  // A manager of one warehouse reports on it only: the filter is fixed.
  const fixedWarehouseId =
    load.warehouses.length === 1 ? load.warehouses[0].id : undefined
  const requested = salesReportInputOf(search)
  const salesInput = requested && {
    ...requested,
    warehouseId: requested.warehouseId ?? fixedWarehouseId,
  }
  const { preset } = executivePeriodOf(search)
  const supplier = load.suppliers.find((item) => item.id === search.proveedor)
  // The reports follow the warehouse and supplier on screen, not its period.
  const downloadPdf = async (choice: PdfChoice) => {
    const data = unwrap(
      await managerDashboardFn({
        data: {
          period: choice.period,
          warehouseId: search.almacen,
          supplierId: search.proveedor,
        },
      }),
    )
    const report = buildManagerPdfReport(choice.kind, data, {
      business: business.name,
      scope: [
        `Almacén ${data.warehouse.name}`,
        supplier && `Proveedor ${supplier.name}`,
      ]
        .filter(Boolean)
        .join(' · '),
      generatedAt: new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Mexico_City',
      }).format(new Date()),
      generatedBy: userName,
    })
    const { downloadPdfReport } =
      await import('#/modules/reports/lib/pdf-render')
    await downloadPdfReport(report)
  }
  // The Excel files cover the period on screen, up to today.
  const excel = dashboard && excelRange(dashboard.sales.range, businessDate())
  const downloadExcel = async (kind: ExcelKind) => {
    if (!excel) return
    const filters = {
      ...excel.range,
      warehouseId: dashboard.warehouse.id,
      supplierId: search.proveedor,
    }
    const meta = monthlyExportMeta(
      business.name,
      [
        `Almacén ${dashboard.warehouse.name}`,
        supplier && `Proveedor ${supplier.name}`,
      ]
        .filter(Boolean)
        .join(' · '),
      userName,
    )
    if (kind === 'entries' || kind === 'cost') {
      await downloadSupplierExcel(kind, filters, meta)
    } else {
      await downloadRangeExcel(kind, filters, meta)
    }
  }
  const description = [
    dashboard?.warehouse.name ??
      (
        load.warehouses.find((item) => item.id === search.almacen) ??
        load.warehouses.at(0)
      )?.name,
    supplier && `Proveedor ${supplier.name}`,
    dashboard && periodHeading(preset, dashboard.sales.range),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      <ReportsHeader
        view="tablero"
        onView={onSearch}
        description={description}
        actions={
          dashboard && (
            <DownloadMenu
              choices={pdfChoices(businessDate())}
              onPdf={downloadPdf}
              onSales={() => setSalesDialog(true)}
              excel={
                excel && {
                  label: excel.label,
                  dayLabel: longRangeLabel({
                    from: excel.range.to,
                    to: excel.range.to,
                  }),
                  tooLong: excel.tooLong,
                  onDownload: downloadExcel,
                }
              }
              onCsv={() =>
                downloadText(
                  salesCsv('day', dashboard.sales.byDay),
                  `tejulacteos-ventas-day-${dashboard.sales.range.from}-${dashboard.sales.range.to}.csv`,
                )
              }
            />
          )
        }
      >
        <OwnerToolbar
          preset={preset}
          search={search}
          warehouses={load.warehouses}
          managedWarehouseId={dashboard?.warehouse.id ?? search.almacen ?? ''}
          suppliers={load.suppliers}
          onChange={onSearch}
        />
      </ReportsHeader>
      {salesDialog && (
        <SalesReportDialog
          initial={prefillSalesForm(
            dashboard?.sales.range,
            businessDate(),
            search,
          )}
          warehouses={load.warehouses}
          suppliers={load.suppliers}
          fixedWarehouseId={fixedWarehouseId}
          today={businessDate()}
          onClose={() => setSalesDialog(false)}
          onRun={(form) => {
            setSalesDialog(false)
            onSearch(searchOfSalesForm(form))
          }}
        />
      )}
      {salesInput && (
        <SalesReportSection
          input={salesInput}
          business={business.name}
          userName={userName}
          onEdit={() => setSalesDialog(true)}
          onClose={() => onSearch(closedSalesSearch)}
        />
      )}
      {load.error && <ReportEmpty>{load.error}</ReportEmpty>}
      {dashboard && (
        <Dashboard
          data={dashboard}
          preset={preset}
          supplierFiltered={Boolean(search.proveedor)}
        />
      )}
    </>
  )
}

function Dashboard({
  data,
  preset,
  supplierFiltered,
}: {
  data: ManagerDashboard
  preset: PeriodPreset
  supplierFiltered: boolean
}) {
  const { sales, previousSales } = data
  const current = metricsOf(
    sales.summary.revenueCents,
    sales.summary.costCents,
    sales.summary.orders,
  )
  const previous = metricsOf(
    previousSales.summary.revenueCents,
    previousSales.summary.costCents,
    previousSales.summary.orders,
  )
  const days = dailySeries(
    { range: sales.range, rows: sales.byDay },
    { range: previousSales.range, rows: previousSales.byDay },
  )
  const noun = comparisonNoun(preset)
  return (
    <DashboardLayout
      emptyText={
        sales.summary.orders > 0
          ? undefined
          : `Sin ventas en ${data.warehouse.name} en este periodo.`
      }
      kpis={
        <PeriodKpis current={current} previous={previous} comparedWith={noun} />
      }
      chart={
        days.length > 1 ? (
          <DailySalesChart
            bars={chartDays(preset, days, businessDate())}
            comparedWith={noun}
            previousLabel={longRangeLabel(
              previousSales.range,
              Number(sales.range.to.slice(0, 4)),
            )}
            hasPrevious={previous.tickets > 0}
          />
        ) : null
      }
      topLabel="Tu almacén hoy"
      top={
        <>
          <OpenCash rows={data.cash.rows} />
          <ManagerAttention
            stock={data.stock}
            warehouseId={data.warehouse.id}
          />
        </>
      }
      control={
        <ControlSummary
          cashCuts={data.cash}
          supplierFiltered={supplierFiltered}
          oneWarehouse
        />
      }
      breakdown={<ManagerBreakdown sales={sales} />}
      bottom={
        <PendingOrders
          orders={data.pendingOrders}
          warehouseId={data.warehouse.id}
        />
      }
    />
  )
}
