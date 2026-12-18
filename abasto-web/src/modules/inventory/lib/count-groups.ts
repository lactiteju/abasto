/**
 * Grouping of the «Conteo de inventario» sheet, so the person counting sees a
 * clear break between product families (e.g. «Saborizada … 1 L» vs
 * «Saborizada Vaquitas … 180 ml»).
 *
 * Rule: a group is the product's catalog category (when it has one) plus its
 * family, taken from the name: the first two words and the measure
 * (`1 L`, `180 ml`, `125 g`…; the last one in the name). Both must match, so a
 * coarse category such as «Lácteos» never merges different presentations.
 * Within a supplier, rows sort by group, then by name.
 */
type Groupable = { name: string; category?: string | null }

const measure =
  /(\d+(?:[.,]\d+)?)\s*(ml|lts?|l|kgs?|grs?|g|pzas?|pz|oz)(?![a-z])/gi

const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function nameParts(name: string) {
  const words = fold(name).replace(measure, ' ').split(/\s+/).filter(Boolean)
  const found = [...fold(name).matchAll(measure)].at(-1)
  const size = found
    ? `${found[1].replace(',', '.')} ${found[2]
        .replace(/^lts?$/, 'l')
        .replace(/^kgs?$/, 'kg')
        .replace(/^grs?$/, 'g')}`
    : ''
  return { words, size }
}

/** «Yoghurt Batido Fresa 125 g» → «yoghurt batido|125 g». */
export function nameFamily(name: string) {
  const { words, size } = nameParts(name)
  return `${words.slice(0, 2).join(' ')}|${size}`
}

/**
 * Whether the sheet draws a line between two consecutive rows. Only a real
 * change of line breaks: another category, another first word, or another
 * second word *and* another size. So sizes of one product («Crema Ácida» 190 ml,
 * 4 L) and flavors of one presentation («Saborizada Chocolate / Fresa 1 L»)
 * stay together, while «Saborizada … 1 L» → «Saborizada Vaquitas … 180 ml»
 * and «Yoghurt Batido» → «Yoghurt Bebible» still split.
 */
function startsGroup(prev: Groupable, cur: Groupable) {
  if (fold(prev.category ?? '') !== fold(cur.category ?? '')) return true
  const a = nameParts(prev.name)
  const b = nameParts(cur.name)
  if (a.words[0] !== b.words[0]) return true
  return a.words[1] !== b.words[1] && a.size !== b.size
}

/** Key shared by the products that belong together on the sheet. */
export function countGroupKey({ name, category }: Groupable) {
  return `${fold(category ?? '')}|${nameFamily(name)}`
}

/** Rows ordered by group then name, plus the indexes that start a new group (after the first). */
export function groupForCount<T extends Groupable>(
  rows: ReadonlyArray<T>,
  collator: Intl.Collator,
) {
  const keyed = rows.map((row) => ({ row, key: countGroupKey(row) }))
  keyed.sort(
    (a, b) =>
      collator.compare(a.key, b.key) ||
      collator.compare(a.row.name, b.row.name),
  )
  const breaks: Array<number> = []
  keyed.forEach(({ row }, index) => {
    if (index > 0 && startsGroup(keyed[index - 1].row, row)) breaks.push(index)
  })
  return { rows: keyed.map(({ row }) => row), breaks }
}
