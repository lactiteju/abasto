import { Field, FieldSelect } from '#/modules/reports/components/report-fields'
import type { ReportCustomer } from '#/modules/reports/types/sales-by-product'

/** "Todos" plus one option per customer; `value` is the customer id, empty for all. */
export function CustomerSelect({
  customers,
  value,
  onChange,
  disabled,
}: {
  customers: Array<ReportCustomer>
  value: string
  /** Empty string means all customers. */
  onChange: (customerId: string) => void
  disabled?: boolean
}) {
  return (
    <Field label="Cliente">
      <FieldSelect
        aria-label="Cliente del reporte"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Todos</option>
        {customers.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </FieldSelect>
    </Field>
  )
}
