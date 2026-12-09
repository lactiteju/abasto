import { useEffect, useState } from 'react'

import { LargeDialog } from '#/components/large-dialog'
import { unwrap } from '#/lib/boundary'
import { ActionButton } from '#/modules/reports/components/report-buttons'
import { CustomerSelect } from '#/modules/reports/components/customer-select'
import {
  Field,
  FieldInput,
  FieldSelect,
} from '#/modules/reports/components/report-fields'
import { salesRangeError } from '#/modules/reports/lib/sales-report-search'
import type { SalesReportForm } from '#/modules/reports/lib/sales-report-search'
import { reportCustomersFn } from '#/modules/reports/server/sales-by-product'
import type {
  ReportSupplier,
  ReportWarehouse,
} from '#/modules/reports/types/reports'
import type { ReportCustomer } from '#/modules/reports/types/sales-by-product'

type SalesReportDialogProps = {
  /** Starting values: the period on screen, or the report being edited. */
  initial: SalesReportForm
  warehouses: Array<ReportWarehouse>
  suppliers: Array<ReportSupplier>
  /** The only agencia the report can cover (a manager of one warehouse): preselected and read-only. */
  fixedWarehouseId?: string
  /** Latest selectable day. */
  today: string
  onRun: (form: SalesReportForm) => void
  onClose: () => void
}

/** Filters of the "Reporte de ventas"; the parent mounts it only while it is open. */
export function SalesReportDialog({
  initial,
  warehouses,
  suppliers,
  fixedWarehouseId,
  today,
  onRun,
  onClose,
}: SalesReportDialogProps) {
  const [form, setForm] = useState(
    fixedWarehouseId ? { ...initial, warehouseId: fixedWarehouseId } : initial,
  )
  const [customers, setCustomers] = useState<Array<ReportCustomer>>([])
  const [customersError, setCustomersError] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setCustomersError(false)
    reportCustomersFn({
      data: form.warehouseId ? { warehouseId: form.warehouseId } : {},
    })
      .then((result) => {
        if (!cancelled) setCustomers(unwrap(result))
      })
      .catch(() => {
        if (!cancelled) setCustomersError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [form.warehouseId])

  const patch = (change: Partial<SalesReportForm>) =>
    setForm((current) => ({ ...current, ...change }))
  const error = salesRangeError(form, today)

  return (
    <LargeDialog
      title="Reporte de ventas"
      description="Elige el periodo y los filtros; verás el resultado en Reportes."
      onClose={onClose}
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!error) onRun(form)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha inicial">
            <FieldInput
              type="date"
              value={form.from}
              max={today}
              required
              aria-invalid={Boolean(error) || undefined}
              onChange={(event) => patch({ from: event.target.value })}
            />
          </Field>
          <Field label="Fecha final">
            <FieldInput
              type="date"
              value={form.to}
              max={today}
              required
              aria-invalid={Boolean(error) || undefined}
              onChange={(event) => patch({ to: event.target.value })}
            />
          </Field>
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
        <Field label="Agencia">
          <FieldSelect
            aria-label="Agencia del reporte"
            value={form.warehouseId}
            disabled={Boolean(fixedWarehouseId)}
            onChange={(event) => patch({ warehouseId: event.target.value })}
          >
            {!fixedWarehouseId && <option value="">Todas</option>}
            {warehouses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <div className="grid gap-1.5">
          <CustomerSelect
            customers={customers}
            value={form.customerId}
            disabled={loading}
            onChange={(customerId) => patch({ customerId })}
          />
          {customersError && (
            <p role="alert" className="text-xs text-destructive">
              No se pudieron cargar los clientes.
            </p>
          )}
          {form.customerId && (
            <p className="text-xs text-muted-foreground">
              Solo incluye ventas de mostrador y tienda; el reparto no tiene
              cliente.
            </p>
          )}
        </div>
        <Field label="Proveedor">
          <FieldSelect
            aria-label="Proveedor del reporte"
            value={form.supplierId}
            onChange={(event) => patch({ supplierId: event.target.value })}
          >
            <option value="">Todos</option>
            {suppliers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.active ? item.name : `${item.name} (inactivo)`}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          <ActionButton type="button" onClick={onClose}>
            Cancelar
          </ActionButton>
          <ActionButton type="submit" tone="primary" disabled={Boolean(error)}>
            Ejecutar
          </ActionButton>
        </div>
      </form>
    </LargeDialog>
  )
}
