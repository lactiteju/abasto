import type { CategoryIcon } from '@abasto/store-contracts'

/**
 * Icons offered for a category, in picker order. The business sells dairy, so the
 * other keys of the contract stay valid for stored rows but are not offered.
 * The artwork of each one is `public/category-icons/<key>.svg`.
 */
const labels = {
  dairy: 'Lácteos',
  milk: 'Leche',
  uhtMilk: 'Leche UHT',
  flavoredMilk: 'Leche saborizada',
  powderedMilk: 'Leche en polvo',
  cream: 'Crema',
  yogurt: 'Yogur batido',
  drinkableYogurt: 'Yogur bebible',
  cheese: 'Queso',
  freshCheese: 'Queso fresco',
  butter: 'Mantequilla',
  iceCream: 'Helado',
  dessert: 'Postres',
  beverages: 'Bebidas',
  other: 'Otros',
} satisfies Partial<Record<CategoryIcon, string>>

type OfferedIcon = keyof typeof labels

export const offeredCategoryIcons = Object.keys(labels) as Array<OfferedIcon>

/** Label and image of a stored icon key; one that is not offered gets the generic one. */
export function categoryIconOf(icon: string): { label: string; src: string } {
  const key = offeredCategoryIcons.find((entry) => entry === icon) ?? 'other'
  return { label: labels[key], src: `/category-icons/${key}.svg` }
}
