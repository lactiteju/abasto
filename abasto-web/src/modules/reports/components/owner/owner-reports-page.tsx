import { useState } from 'react'

import { useBusiness } from '#/modules/business/hooks/use-business'
import { ClientError, unwrap } from '#/lib/boundary'
import { metricsOf } from '#/modules/executive/lib/profitability'
import {
  defaultNonMovingDays,
  executivePeriodOf,
} from '#/modules/executive/lib/search'
import type { ExecutiveSearch } from '#/modules/executive/lib/search'
import { businessDate } from '#/modules/orders/services/clock'
import { ControlSummary } from '#/modules/reports/components/owner/control-summary'
import { DashboardLayout } from '#/modules/reports/components/dashboard-layout'
import { ReportsHeader } from '#/modules/reports/components/reports-header'
import { DailySalesChart } from '#/modules/reports/components/owner/daily-sales-chart'
import { InventoryToday } from '#/modules/reports/components/owner/inventory-today'
import { OwnerAttention } from '#/modules/reports/components/owner/owner-attention'
import { OwnerToolbar } from '#/modules/reports/components/owner/owner-toolbar'
import { PeriodKpis } from '#/modules/reports/components/owner/period-kpis'
import { SalesBreakdown } from '#/modules/reports/components/owner/sales-breakdown'
import { downloadRangeExcel } from '#/modules/reports/components/monthly/monthly-excel-download'
import { downloadSupplierExcel } from '#/modules/reports/components/owner/supplier-excel-download'
import { monthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import { DownloadMenu } from '#/modules/reports/components/owner/download-menu'
import type { ExcelKind } from '#/modules/reports/components/owner/download-menu'
import { SalesReportDialog } from '#/modules/reports/components/sales-report/sales-report-dialog'
import { SalesReportSection } from '#/modules/reports/components/sales-report/sales-report-section'
import { ReportEmpty } from '#/modules/reports/components/report-empty'
import type { MonthlySearch } from '#/modules/reports/lib/monthly-search'
import { downloadText, salesCsv } from '#/modules/reports/lib/csv'
import { dailySeries, previousTotals } from '#/modules/reports/lib/owner-series'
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
import { buildPdfReport } from '#/modules/reports/lib/pdf-report'
import { excelRange, longRangeLabel } from '#/modules/reports/lib/period'
import { ownerDashboardFn } from '#/modules/reports/server/owner-reports'
import type { OwnerReportsLoad } from '#/modules/reports/server/load-owner-reports'
import type { OwnerDashboardData } from '#/modules/reports/types/owner-dashboard'
import type { PeriodPreset } from '#/modules/reports/types/reports'

type OwnerReportsPageProps = {
  load: OwnerReportsLoad
  search: ExecutiveSearch & SalesReportSearch
  onSearch: (
    patch: Partial<ExecutiveSearch & MonthlySearch & SalesReportSearch>,
  ) => void
  /** Who is signed in; printed on the PDF reports. */
  userName?: string
}

/**
 * Owner dashboard: the chosen period in one flow, with today's stock beside
 * the chart and the breakdown.
 */
export function OwnerReportsPage({
  load,
  search,
  onSearch,
  userName,
}: OwnerReportsPageProps) {
  const business = useBusiness()
  const [salesDialog, setSalesDialog] = useState(false)
  if (!load.allowed) {
    return (
      <p className="text-sm text-ink-muted">
        No tienes permiso para esta acción.
      </p>
    )
  }
  const { data } = load
  const salesInput = salesReportInputOf(search)
  const { preset } = executivePeriodOf(search)
  const warehouse = load.warehouses.find((item) => item.id === search.almacen)
  const supplier = load.suppliers.find((item) => item.id === search.proveedor)
  // The reports follow the warehouse and supplier on screen, not its period.
  const downloadPdf = async (choice: PdfChoice) => {
    const dashboard = unwrap(
      await ownerDashboardFn({
        data: {
          period: choice.period,
          warehouseId: search.almacen,
          supplierId: search.proveedor,
          days: search.sinventa ?? defaultNonMovingDays,
        },
      }),
    )
    if (!dashboard.data) {
      throw new ClientError(
        'unexpected',
        dashboard.error ?? 'No se pudo generar el reporte.',
      )
    }
    const report = buildPdfReport(choice.kind, dashboard.data, {
      business: business.name,
      scope: [
        warehouse
          ? `Almacén ${warehouse.name}`
          : `Todo el negocio · ${load.warehouses.length} almacenes`,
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
  const scope = [
    warehouse
      ? `Almacén ${warehouse.name}`
      : `Todo el negocio · ${load.warehouses.length} almacenes`,
    supplier && `Proveedor ${supplier.name}`,
  ]
    .filter(Boolean)
    .join(' · ')
  // The Excel files cover the period on screen, up to today.
  const excel = data && excelRange(data.sales.range, businessDate())
  const downloadExcel = async (kind: ExcelKind) => {
    if (!excel) return
    const filters = {
      ...excel.range,
      warehouseId: search.almacen,
      supplierId: search.proveedor,
    }
    const meta = monthlyExportMeta(business.name, scope, userName)
    if (kind === 'entries' || kind === 'cost') {
      await downloadSupplierExcel(kind, filters, meta)
    } else {
      await downloadRangeExcel(kind, filters, meta)
    }
  }
  const description = [
    warehouse?.name ?? 'Todos los almacenes',
    supplier && `Proveedor ${supplier.name}`,
    data && periodHeading(preset, data.margin.range),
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
          <DownloadMenu
            choices={pdfChoices(businessDate())}
            onPdf={downloadPdf}
            onSales={() => setSalesDialog(true)}
            excel={
              excel
                ? {
                    label: excel.label,
                    dayLabel: longRangeLabel({
                      from: excel.range.to,
                      to: excel.range.to,
                    }),
                    tooLong: excel.tooLong,
                    onDownload: downloadExcel,
                  }
                : undefined
            }
            onCsv={
              data
                ? () =>
                    downloadText(
                      salesCsv('day', data.sales.byDay),
                      `tejulacteos-ventas-day-${data.sales.range.from}-${data.sales.range.to}.csv`,
                    )
                : undefined
            }
          />
        }
      >
        <OwnerToolbar
          preset={preset}
          search={search}
          warehouses={load.warehouses}
          suppliers={load.suppliers}
          onChange={onSearch}
        />
      </ReportsHeader>
      {salesDialog && (
        <SalesReportDialog
          initial={prefillSalesForm(data?.sales.range, businessDate(), search)}
          warehouses={load.warehouses}
          suppliers={load.suppliers}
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
      {data && (
        <Dashboard
          data={data}
          preset={preset}
          search={search}
          onSearch={onSearch}
        />
      )}
    </>
  )
}

function Dashboard({
  data,
  preset,
  search,
  onSearch,
}: {
  data: OwnerDashboardData
  preset: PeriodPreset
  search: ExecutiveSearch
  onSearch: OwnerReportsPageProps['onSearch']
}) {
  const { margin, ranking } = data
  const current = metricsOf(
    margin.summary.revenueCents,
    margin.summary.costCents,
    margin.summary.orders,
  )
  const previous = previousTotals(ranking.rows)
  const days = dailySeries(
    { range: data.sales.range, rows: data.sales.byDay },
    { range: data.previousSales.range, rows: data.previousSales.byDay },
  )
  const noun = comparisonNoun(preset)
  return (
    <DashboardLayout
      emptyText={
        margin.summary.orders > 0
          ? undefined
          : 'No hay pedidos entregados en este periodo.'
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
              ranking.previousRange,
              Number(margin.range.to.slice(0, 4)),
            )}
            hasPrevious={previous.tickets > 0}
          />
        ) : null
      }
      top={<OwnerAttention stockAlerts={data.stockAlerts} />}
      control={
        <ControlSummary
          cashCuts={data.cashCuts}
          supplierRecovery={data.supplierRecovery}
          supplierFiltered={Boolean(search.proveedor)}
          warehouseFiltered={Boolean(search.almacen)}
        />
      }
      breakdown={<SalesBreakdown margin={margin} />}
      bottom={
        <InventoryToday
          inventory={data.inventory}
          nonMoving={data.nonMoving}
          onSearch={onSearch}
        />
      }
    />
  )
}
