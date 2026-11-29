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
import { InventoryRail } from '#/modules/reports/components/owner/inventory-rail'
import {
  ColumnHeading,
  Panel,
} from '#/modules/reports/components/owner/owner-panel'
import { OwnerToolbar } from '#/modules/reports/components/owner/owner-toolbar'
import { PeriodResult } from '#/modules/reports/components/owner/period-result'
import { SalesBreakdown } from '#/modules/reports/components/owner/sales-breakdown'
import { downloadRangeExcel } from '#/modules/reports/components/monthly/monthly-excel-download'
import type { MonthlyExcelKind } from '#/modules/reports/components/monthly/monthly-excel-download'
import { monthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import { DownloadMenu } from '#/modules/reports/components/owner/download-menu'
import { SalesReportDialog } from '#/modules/reports/components/sales-report/sales-report-dialog'
import { SalesReportSection } from '#/modules/reports/components/sales-report/sales-report-section'
import { ReportEmpty } from '#/modules/reports/components/report-empty'
import { ReportViewSwitch } from '#/modules/reports/components/report-view-switch'
import type { MonthlySearch } from '#/modules/reports/lib/monthly-search'
import { downloadText, salesCsv } from '#/modules/reports/lib/csv'
import {
  dailySeries,
  previousTotals,
  relativeChangeBps,
} from '#/modules/reports/lib/owner-series'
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
 * Owner dashboard on one screen: the chosen period on the left, today's
 * inventory on a rail at the right.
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
  const downloadExcel = async (kind: MonthlyExcelKind) => {
    if (!excel) return
    await downloadRangeExcel(
      kind,
      {
        ...excel.range,
        warehouseId: search.almacen,
        supplierId: search.proveedor,
      },
      monthlyExportMeta(business.name, scope, userName),
    )
  }
  return (
    <>
      <ReportViewSwitch value="tablero" onChange={onSearch} />
      <OwnerToolbar
        preset={preset}
        search={search}
        warehouses={load.warehouses}
        suppliers={load.suppliers}
        onChange={onSearch}
        actions={
          <DownloadMenu
            choices={pdfChoices(businessDate())}
            onPdf={downloadPdf}
            onSales={() => setSalesDialog(true)}
            excel={
              excel
                ? {
                    label: excel.label,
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
      />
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
        <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_352px]">
          <PeriodColumn data={data} preset={preset} search={search} />
          <InventoryRail
            inventory={data.inventory}
            nonMoving={data.nonMoving}
            stockAlerts={data.stockAlerts}
            onSearch={onSearch}
          />
        </div>
      )}
    </>
  )
}

function PeriodColumn({
  data,
  preset,
  search,
}: {
  data: OwnerDashboardData
  preset: PeriodPreset
  search: ExecutiveSearch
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
    <section
      aria-labelledby="reportes-periodo"
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
    >
      <ColumnHeading
        id="reportes-periodo"
        title={periodHeading(preset, margin.range)}
        note={`comparado con ${noun === 'periodo anterior' ? '' : `${noun}, `}${longRangeLabel(ranking.previousRange, Number(margin.range.to.slice(0, 4)))}`}
      />
      {margin.summary.orders > 0 ? (
        <>
          <PeriodResult
            current={current}
            revenueChangeBps={relativeChangeBps(
              current.revenueCents,
              previous.revenueCents,
            )}
            comparedWith={noun}
            bars={
              days.length > 1 ? chartDays(preset, days, businessDate()) : []
            }
          />
          <SalesBreakdown margin={margin} />
        </>
      ) : (
        <Panel className="px-[22px] py-5 text-sm text-muted-foreground">
          No hay pedidos entregados en este periodo.
        </Panel>
      )}
      <ControlSummary
        cashCuts={data.cashCuts}
        supplierRecovery={data.supplierRecovery}
        supplierFiltered={Boolean(search.proveedor)}
        warehouseFiltered={Boolean(search.almacen)}
      />
    </section>
  )
}
