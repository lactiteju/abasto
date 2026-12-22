import { orderCode } from '#/modules/counter/lib/order-format'

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Orders whose customer or code contains the text, ignoring accents and case. */
export function searchOrders<T extends { id: string; customerName: string }>(
  orders: ReadonlyArray<T>,
  query: string,
): Array<T> {
  const text = normalize(query)
  return orders.filter(
    (order) =>
      normalize(order.customerName).includes(text) ||
      normalize(orderCode(order.id)).includes(text),
  )
}
