import type { ReactElement } from 'react';
import { FlatList, View } from 'react-native';
import type { Product } from '@/shared/products';
import { ProductCard } from './product-card';

type ProductGridProps = {
  products: Product[];
  /** Everything above the grid; scrolls with it. */
  header?: ReactElement;
  footer?: ReactElement;
  /** Shown instead of the grid when there are no products (loading, error, no results). */
  empty?: ReactElement;
  /** Room for a bar floating over the end of the list. */
  bottomInset?: number;
};

/** Two-column product list that scrolls down and renders rows as they come into view. */
export function ProductGrid({ products, header, footer, empty, bottomInset = 24 }: ProductGridProps) {
  return <FlatList
    data={products}
    keyExtractor={product => product.id}
    numColumns={2}
    showsVerticalScrollIndicator={false}
    keyboardShouldPersistTaps="handled"
    ListHeaderComponent={header}
    ListFooterComponent={footer}
    ListEmptyComponent={empty}
    contentContainerStyle={{ paddingBottom: bottomInset }}
    columnWrapperStyle={{ paddingHorizontal: 11 }}
    initialNumToRender={8}
    renderItem={({ item }) => <View className="w-1/2 px-[5px] pb-2.5"><ProductCard product={item} /></View>}
  />;
}
