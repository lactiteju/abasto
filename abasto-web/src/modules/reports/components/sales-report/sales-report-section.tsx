import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { ClientError, unwrap } from '#/lib/boundary'
import {
  Panel,
  PlainTable,
  numericCell,
} from '#/modules/reports/components/owner/owner-panel'
import { ActionButton } from '#/modules/reports/components/report-buttons'
import { ReportEmpty } from '#/modules/reports/components/report-empty'
import { RowActionsMenu } from '#/components/row-actions-menu'
import { monthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  salesFilterLines,
  salesReportColumns,
  salesReportTitle,
  salesRowCells,
  salesTotalCells,
} from '#/modules/reports/lib/sales-by-product-sheet'
import { salesByProductFn } from '#/modules/reports/server/sales-by-product'
import type {
  SalesByProduct,
  SalesByProductInput,
} from '#/modules/reports/types/sales-by-product'

type SalesReportSectionProps = {
  input: SalesByProductInput
  business: string
  userName?: string
  onEdit: () => void
  onClose: () => void
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; report: SalesByProduct }

const rightAligned = new Set([2, 3, 4])

/** "Reporte de ventas" on screen: the applied filters, the table with its totals and the exports. */
export function SalesReportSection({
  input,
  business,
  userName,
  onEdit,
  onClose,
}: SalesReportSectionProps) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const key = JSON.stringify(input)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    salesByProductFn({ data: JSON.parse(key) as SalesByProductInput })
      .then((result) => {
        if (!cancelled) setState({ status: 'ready', report: unwrap(result) })
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setState({
          status: 'error',
          message:
            cause instanceof ClientError
              ? cause.message
              : 'No se pudo generar el reporte. Intenta de nuevo.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const report = state.status === 'ready' ? state.report : undefined

  const exportAs = (kind: 'pdf' | 'xlsx') => async () => {
    if (!report) return
    try {
      const meta = monthlyExportMeta(business, '', userName)
      if (kind === 'pdf') {
        const [{ buildSalesPdf }, { downloadPdfReport }] = await Promise.all([
          import('#/modules/reports/lib/sales-by-product-pdf'),
          import('#/modules/reports/lib/pdf-render'),
        ])
        await downloadPdfReport(buildSalesPdf(report, meta))
      } else {
        const { downloadSalesXlsx } =
          await import('#/modules/reports/lib/sales-by-product-xlsx')
        await downloadSalesXlsx(report, meta)
      }
    } catch (cause) {
      toast.error(
        cause instanceof ClientError
          ? cause.message
          : 'No se pudo generar el reporte. Intenta de nuevo.',
      )
    }
  }

  return (
    <section
      aria-labelledby="reportes-ventas"
      className="mb-5 grid min-w-0 gap-3.5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2
          id="reportes-ventas"
          className="mr-auto text-[13px] font-bold tracking-[0.6px] text-ink-heading uppercase"
        >
          {salesReportTitle}
        </h2>
        <ActionButton type="button" onClick={onEdit}>
          Editar filtros
        </ActionButton>
        <ActionButton type="button" onClick={onClose}>
          Cerrar
        </ActionButton>
        <RowActionsMenu
          label="Exportar reporte de ventas"
          items={[
            {
              key: 'pdf',
              label: 'Exportar PDF',
              disabled: !report,
              onSelect: () => void exportAs('pdf')(),
            },
            {
              key: 'xlsx',
              label: 'Exportar Excel',
              disabled: !report,
              onSelect: () => void exportAs('xlsx')(),
            },
          ]}
        />
      </div>
      {state.status === 'loading' && (
        <p role="status" className="text-sm text-muted-foreground">
          Generando reporte…
        </p>
      )}
      {state.status === 'error' && (
        <ReportEmpty className="py-8">{state.message}</ReportEmpty>
      )}
      {report && (
        <Panel className="grid gap-4 px-[22px] py-5">
          <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2 min-[1180px]:grid-cols-4">
            {salesFilterLines(report).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold text-ink-row">{value}</dd>
              </div>
            ))}
          </dl>
          {report.rows.length === 0 ? (
            <ReportEmpty className="py-10">
              No hay ventas con estos filtros.
            </ReportEmpty>
          ) : (
            <PlainTable>
              <thead>
                <tr>
                  {salesReportColumns.map((name, index) => (
                    <th
                      key={name}
                      scope="col"
                      className={
                        rightAligned.has(index) ? 'text-right' : undefined
                      }
                    >
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr key={row.productId}>
                    {salesRowCells(row).map((cell, index) => (
                      <td
                        key={salesReportColumns[index]}
                        className={
                          rightAligned.has(index) ? numericCell : undefined
                        }
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold text-ink-heading">
                  {salesTotalCells(report.totals).map((cell, index) => (
                    <td
                      key={salesReportColumns[index]}
                      className={
                        rightAligned.has(index)
                          ? `${numericCell} border-t border-border`
                          : 'border-t border-border'
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </PlainTable>
          )}
        </Panel>
      )}
    </section>
  )
}
