import { Facet } from '#/modules/store/components/catalog-filters'
import type { BrandTab } from '#/modules/store/lib/catalog-filter'

type BrandNavProps = {
  tabs: Array<BrandTab>
  total: number
  value: string | undefined
  onChange: (brand: string | undefined) => void
}

/** Brand filter: options with their product count, no extent bars. */
export function BrandNav({ tabs, total, value, onChange }: BrandNavProps) {
  return (
    <Facet
      title="Marca"
      options={tabs}
      total={total}
      value={value}
      onChange={onChange}
    />
  )
}
