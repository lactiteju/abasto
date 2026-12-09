import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { FieldSelect } from '#/modules/counter/components/form-controls'
import { hasWarehouseChoice } from '#/modules/warehouses/lib/warehouse-choice'
import { PageHeading } from '#/components/page-heading'
import { CustomerButton } from '#/modules/customers/components/customer-button'
import { CustomerDetailDialog } from '#/modules/customers/components/customer-detail-dialog'
import { CustomersTable } from '#/modules/customers/components/customers-table'
import { CustomerFormDialog } from '#/modules/customers/forms/customer-form-dialog'
import { useSaveCustomer } from '#/modules/customers/hooks/use-customers'
import { filterCustomers } from '#/modules/customers/lib/customer-search'
import { activeFirst } from '#/modules/customers/lib/customer-sort'
import { selectableOptions } from '#/modules/customers/lib/customer-labels'

import type { PresentationOption } from '#/modules/customers/lib/customer-view'
import type { CustomersOverview } from '#/modules/customers/server/customers'

type Editor = { customerId?: string } | undefined

type CustomersPageProps = {
  overview: CustomersOverview
  presentations: ReadonlyArray<PresentationOption>
  onSelectWarehouse: (warehouseId: string) => void
}

export function CustomersPage({
  overview,
  presentations,
  onSelectWarehouse,
}: CustomersPageProps) {
  const { canManage, customers, rules, warehouses, selectedId } = overview
  const warehouseId = selectedId ?? ''
  const save = useSaveCustomer(warehouseId)
  const [query, setQuery] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [detailId, setDetailId] = useState<string>()
  const [editor, setEditor] = useState<Editor>()

  const visible = showInactive
    ? customers
    : customers.filter(({ active }) => active)
  const hasInactive = customers.some(({ active }) => !active)
  const detail = customers.find(({ id }) => id === detailId)
  const editing = customers.find(({ id }) => id === editor?.customerId)

  return (
    <>
      <PageHeading
        title="Clientes"
        description="Conoce a quién le vendes y bajo qué condiciones."
        actions={
          <>
            {hasWarehouseChoice(warehouses) && (
              <label className="flex min-w-[200px] items-center gap-2 text-[13px] font-medium text-[#513f45]">
                <span className="shrink-0">Almacén</span>
                <FieldSelect
                  value={warehouseId}
                  onChange={(event) => {
                    setDetailId(undefined)
                    setEditor(undefined)
                    onSelectWarehouse(event.target.value)
                  }}
                >
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </FieldSelect>
              </label>
            )}
            {canManage && selectedId && (
              <CustomerButton
                tone="primary"
                className="min-h-[38px] px-2.5 py-2 text-xs md:min-h-[44px] md:px-[17px] md:py-2.5 md:text-sm"
                onClick={() => setEditor({})}
              >
                <PlusIcon className="size-4" />
                Nuevo cliente
              </CustomerButton>
            )}
          </>
        }
      />
      <div className="my-5 flex flex-wrap gap-3">
        <input
          aria-label="Buscar cliente"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nombre, contacto o teléfono…"
          className="min-w-0 flex-[1_1_100%] rounded-lg border border-[#dee4dc] bg-white px-3 py-2.5 text-[13px] text-[#37473c] md:flex-1"
        />
        {canManage && hasInactive && (
          <label className="flex items-center gap-2 text-[13px] text-[#503f45]">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
            />
            Mostrar inactivos
          </label>
        )}
      </div>
      <CustomersTable
        customers={activeFirst(filterCustomers(visible, query))}
        canManage={canManage}
        rules={rules}
        onView={setDetailId}
      />
      {detail && (
        <CustomerDetailDialog
          warehouseId={warehouseId}
          customer={detail}
          rules={rules[detail.id] ?? []}
          presentations={presentations}
          canManage={canManage}
          onClose={() => setDetailId(undefined)}
          onEdit={() => {
            setEditor({ customerId: detail.id })
            setDetailId(undefined)
          }}
        />
      )}
      {canManage && editor && (
        <CustomerFormDialog
          key={editor.customerId ?? 'new'}
          customer={editing}
          rules={editing ? (rules[editing.id] ?? []) : []}
          presentations={selectableOptions(
            presentations,
            (editing ? (rules[editing.id] ?? []) : []).map(
              (rule) => rule.presentationId,
            ),
          )}
          onSubmit={save}
          onClose={() => setEditor(undefined)}
        />
      )}
    </>
  )
}
