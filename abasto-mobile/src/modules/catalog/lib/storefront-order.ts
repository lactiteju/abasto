import type { StoreCategory } from '@abasto/store-contracts';
import { productAvailability, type Product } from '@/shared/products';

/**
 * Managed categories that have products here, in the order set in abasto-web. A category
 * missing from the list (not loaded yet, or just renamed) still shows, at the end.
 */
export function visibleCategories(managed: StoreCategory[], products: Product[]): StoreCategory[] {
  const used = new Set(products.map(product => product.category));
  const listed = managed.filter(category => used.delete(category.name));
  return [...listed, ...[...used].map(name => ({ name, icon: 'other' }))];
}

/** Best sellers first (`featured` holds product ids in that order); sold-out products go last. */
export function sortByBestSelling(products: Product[], featured: string[]): Product[] {
  const rank = new Map(featured.map((id, index) => [id, index]));
  const position = (product: Product) => rank.get(product.id) ?? featured.length;
  const soldOut = (product: Product) => Number(productAvailability(product) === 'Agotado');
  return [...products].sort((a, b) => soldOut(a) - soldOut(b) || position(a) - position(b));
}
