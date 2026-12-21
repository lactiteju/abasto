import { useState } from 'react';
import { useStorefront } from '@/modules/catalog/hooks/use-storefront';
import { useCartLines } from '@/shared/cart-store';
import { productAvailability } from '@/shared/products';

/**
 * Available products to add from the cart, best sellers first. It leaves out what was in the cart
 * when the screen opened; a product added from here stays in place so its stepper can be used.
 */
export function useCartSuggestions() {
  const { products } = useStorefront();
  const lines = useCartLines();
  const [initialIds] = useState(() => new Set(lines.map(line => line.presentationId)));
  return products.filter(product => productAvailability(product) !== 'Agotado' && !product.presentations.some(presentation => initialIds.has(presentation.id)));
}
