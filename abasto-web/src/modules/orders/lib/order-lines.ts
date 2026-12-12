/** Order lines A→Z by product name, ignoring case and accents; stable per presentation. */
export function sortOrderLines<
  T extends { productName: string; presentationName: string },
>(lines: ReadonlyArray<T>): Array<T> {
  const compare = (a: string, b: string) =>
    a.localeCompare(b, 'es', { sensitivity: 'base' })
  return [...lines].sort(
    (a, b) =>
      compare(a.productName, b.productName) ||
      compare(a.presentationName, b.presentationName),
  )
}
