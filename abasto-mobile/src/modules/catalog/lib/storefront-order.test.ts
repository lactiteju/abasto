import type { Availability } from '@abasto/store-contracts';
import type { Product } from '@/shared/products';
import { sortByBestSelling, visibleCategories } from './storefront-order';

const product = (id: string, category = 'Lácteos', availability: Availability = 'Disponible'): Product => ({
  id, name: id, brand: '', description: '', category, imageUrl: null,
  presentations: [{ id: `${id}-p`, name: 'Pieza', factor: 1, isDefault: true, priceCents: 100, availability }],
});
const ids = (products: Product[]) => products.map(item => item.id);

describe('visibleCategories', () => {
  const managed = [{ name: 'Bebidas', icon: 'beverages' }, { name: 'Botanas', icon: 'snacks' }, { name: 'Lácteos', icon: 'dairy' }];

  it('keeps the managed order and hides categories without products', () => {
    expect(visibleCategories(managed, [product('a'), product('b', 'Bebidas'), product('c')])).toEqual([managed[0], managed[2]]);
  });

  it('adds a product category that is not in the managed list at the end, with the generic icon', () => {
    expect(visibleCategories(managed, [product('a', 'Nueva'), product('b')])).toEqual([managed[2], { name: 'Nueva', icon: 'other' }]);
  });
});

describe('sortByBestSelling', () => {
  it('puts best sellers first and keeps the catalog order for the rest', () => {
    const products = [product('a'), product('b'), product('c'), product('d')];
    expect(ids(sortByBestSelling(products, ['c', 'b', 'gone']))).toEqual(['c', 'b', 'a', 'd']);
    expect(ids(products)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('sends sold-out products last, even best sellers', () => {
    expect(ids(sortByBestSelling([product('a', 'Lácteos', 'Agotado'), product('b'), product('c', 'Lácteos', 'Pocas')], ['a', 'c']))).toEqual(['c', 'b', 'a']);
  });
});
