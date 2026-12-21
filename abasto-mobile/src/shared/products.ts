import type { Availability, StoreProduct } from '@abasto/store-contracts';
import type { Presentation } from './presentations';

export type Product = StoreProduct;

/** Best availability among a product's presentations. */
export function productAvailability(product: Product): Availability {
  if (product.presentations.some(p => p.availability === 'Disponible')) return 'Disponible';
  if (product.presentations.some(p => p.availability === 'Pocas')) return 'Pocas';
  return 'Agotado';
}

export const availabilityLabel: Record<Availability, string> = { Disponible: 'Disponible', Pocas: 'Pocas piezas', Agotado: 'Agotado' };

/** "Caja × 24 piezas" or just "Pieza". */
export const packLabel = (presentation: Presentation) => (presentation.factor > 1 ? `${presentation.name} × ${presentation.factor} piezas` : presentation.name);

/** Finds a presentation (and its product) by id across a catalog. */
export function findPresentation(products: Product[], presentationId: string) {
  for (const product of products) {
    const presentation = product.presentations.find(p => p.id === presentationId);
    if (presentation) return { product, presentation };
  }
  return undefined;
}
