import type { Branch } from '@abasto/store-contracts'
import { useCallback, useEffect, useState } from 'react'

import { useActionRunner, messageOf } from '#/hooks/use-action-runner'
import { unwrap } from '#/lib/boundary'
import type { SaveCustomerInput } from '#/modules/customers/lib/customer-inputs'
import {
  customerBranchesFn,
  customerOrdersFn,
  saveCustomerFn,
  setCustomerActiveFn,
} from '#/modules/customers/server/customers'
import type { CustomerOrder } from '#/modules/customers/server/customer-orders'

/** Saves a customer and reloads the page; resolves to whether it worked. */
export function useSaveCustomer(warehouseId: string) {
  const run = useActionRunner()
  // A failed save refreshes too: the customer may exist already (see save-customer).
  return async (input: SaveCustomerInput) =>
    (await run(
      () => saveCustomerFn({ data: { warehouseId, customer: input } }),
      'Cliente guardado.',
    )) !== undefined
}

/** Soft-deletes (active=false) or reactivates a customer; true on success. */
export function useSetCustomerActive(warehouseId: string) {
  const run = useActionRunner()
  return {
    pending: run.pending,
    set: async (id: string, active: boolean) =>
      (await run(
        () => setCustomerActiveFn({ data: { warehouseId, id, active } }),
        active ? 'Cliente reactivado.' : 'Cliente eliminado.',
      )) !== undefined,
  }
}

export type OrdersState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; orders: Array<CustomerOrder> }

/** A customer's orders, fetched when their detail opens. */
export function useCustomerOrders(customerId: string, warehouseId: string) {
  const [state, setState] = useState<OrdersState>({ status: 'loading' })
  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const orders = unwrap(
        await customerOrdersFn({ data: { customerId, warehouseId } }),
      )
      setState({ status: 'ready', orders })
    } catch (failure) {
      setState({ status: 'error', message: messageOf(failure) })
    }
  }, [customerId, warehouseId])
  useEffect(() => {
    void load()
  }, [load])
  return { state, reload: load }
}

export type BranchesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; branches: Array<Branch> }

/** A customer's branches, fetched when their detail opens. */
export function useCustomerBranches(customerId: string, warehouseId: string) {
  const [state, setState] = useState<BranchesState>({ status: 'loading' })
  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const branches = unwrap(
        await customerBranchesFn({ data: { customerId, warehouseId } }),
      )
      setState({ status: 'ready', branches })
    } catch (failure) {
      setState({ status: 'error', message: messageOf(failure) })
    }
  }, [customerId, warehouseId])
  useEffect(() => {
    void load()
  }, [load])
  return { state, reload: load }
}
