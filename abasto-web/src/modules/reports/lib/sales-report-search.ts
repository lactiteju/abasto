import { AppError } from '#/lib/errors'
import {
  MAX_EXPORT_DAYS,
  addDays,
  dayRange,
  isBusinessDate,
} from '#/modules/reports/lib/period'
import type { DateRange } from '#/modules/reports/types/reports'
import type { SalesByProductInput } from '#/modules/reports/types/sales-by-product'

/** URL state of the on-screen "Reporte de ventas" of the owner Reportes view. */
export type SalesReportSearch = {
  /** The report is open. */
  ventas?: true
  vdesde?: string
  vhasta?: string
  valmacen?: string
  vcliente?: string
  vproveedor?: string
}

const salesKeys = [
  'ventas',
  'vdesde',
  'vhasta',
  'valmacen',
  'vcliente',
  'vproveedor',
] as const

const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined

const date = (value: unknown) =>
  typeof value === 'string' && isBusinessDate(value) ? value : undefined

/** Keeps only well-formed values; the service validates the range and the ids. */
export function parseSalesReportSearch(
  raw: Record<string, unknown>,
): SalesReportSearch {
  const open = [true, 1, '1', 'true'].includes(raw.ventas as never)
  return {
    ...(open ? { ventas: true as const } : {}),
    ...(date(raw.vdesde) ? { vdesde: date(raw.vdesde) } : {}),
    ...(date(raw.vhasta) ? { vhasta: date(raw.vhasta) } : {}),
    ...(text(raw.valmacen) ? { valmacen: text(raw.valmacen) } : {}),
    ...(text(raw.vcliente) ? { vcliente: text(raw.vcliente) } : {}),
    ...(text(raw.vproveedor) ? { vproveedor: text(raw.vproveedor) } : {}),
  }
}

/** The search without the report keys: the dashboard loader must not reload for them. */
export function withoutSalesReport<T extends SalesReportSearch>(
  search: T,
): Omit<T, keyof SalesReportSearch> {
  const rest: Record<string, unknown> = { ...search }
  for (const key of salesKeys) delete rest[key]
  return rest as Omit<T, keyof SalesReportSearch>
}

/** Input of the server function; undefined when the report is closed or has no range. */
export function salesReportInputOf(
  search: SalesReportSearch,
): SalesByProductInput | undefined {
  if (!search.ventas || !search.vdesde || !search.vhasta) return undefined
  return {
    from: search.vdesde,
    to: search.vhasta,
    ...(search.valmacen ? { warehouseId: search.valmacen } : {}),
    ...(search.vproveedor ? { supplierId: search.vproveedor } : {}),
    ...(search.vcliente ? { customerId: search.vcliente } : {}),
  }
}

/** Values of the filters form. Empty ids mean "Todos". */
export type SalesReportForm = {
  from: string
  to: string
  warehouseId: string
  customerId: string
  supplierId: string
}

/** Form values for the period on screen: up to today, at most MAX_EXPORT_DAYS ending there. */
export function prefillSalesForm(
  period: DateRange | undefined,
  today: string,
  current: SalesReportSearch,
): SalesReportForm {
  if (current.ventas && current.vdesde && current.vhasta) {
    return {
      from: current.vdesde,
      to: current.vhasta,
      warehouseId: current.valmacen ?? '',
      customerId: current.vcliente ?? '',
      supplierId: current.vproveedor ?? '',
    }
  }
  const to = period && period.to < today ? period.to : today
  const earliest = addDays(to, -(MAX_EXPORT_DAYS - 1))
  const from = period ? (period.from > earliest ? period.from : earliest) : to
  return {
    from: from > to ? to : from,
    to,
    warehouseId: '',
    customerId: '',
    supplierId: '',
  }
}

/** The search that opens the report with the form's values. */
export const searchOfSalesForm = (form: SalesReportForm): SalesReportSearch => ({
  ventas: true,
  vdesde: form.from,
  vhasta: form.to,
  valmacen: form.warehouseId || undefined,
  vcliente: form.customerId || undefined,
  vproveedor: form.supplierId || undefined,
})

/** Closing the report clears every key. */
export const closedSalesSearch: Record<keyof SalesReportSearch, undefined> = {
  ventas: undefined,
  vdesde: undefined,
  vhasta: undefined,
  valmacen: undefined,
  vcliente: undefined,
  vproveedor: undefined,
}

/** Message under the dates when the range is not allowed; same rules as the server. */
export function salesRangeError(
  range: { from: string; to: string },
  today: string,
): string | undefined {
  try {
    dayRange(range.from, range.to, today)
    return undefined
  } catch (error) {
    if (error instanceof AppError) return error.message
    throw error
  }
}
