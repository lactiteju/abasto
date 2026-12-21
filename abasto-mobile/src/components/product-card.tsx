import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useCartStore } from '@/shared/cart-store';
import { defaultPresentation, money, pieceLabel, presentationById } from '@/shared/presentations';
import { packLabel, productAvailability, type Product } from '@/shared/products';
import { Badge } from './ui/Badge';
import { BrandText as Text } from './ui/brand-text';
import { PresentationSelector } from './ui/PresentationSelector';
import { ProductImage } from './ui/ProductImage';
import { QuantityStepper } from './ui/QuantityStepper';

const icons = {
  add: { ios: 'plus', android: 'add', web: 'add' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  remove: { ios: 'trash', android: 'delete', web: 'delete' },
} as const satisfies Record<string, React.ComponentProps<typeof SymbolView>['name']>;

/** Round "+" over the photo that turns into a stepper once the product is in the cart. */
function AddControl({ presentationId, name, soldOut }: { presentationId: string; name: string; soldOut: boolean }) {
  const quantity = useCartStore(state => (state.warehouseId ? state.carts[state.warehouseId] : undefined)?.find(line => line.presentationId === presentationId)?.quantity ?? 0);
  const add = useCartStore(state => state.add);
  const setQuantity = useCartStore(state => state.setQuantity);
  if (quantity === 0) {
    if (soldOut) return null;
    return <Pressable accessibilityRole="button" accessibilityLabel={`Agregar ${name}`} onPress={() => add(presentationId)} className="absolute bottom-2 right-2 h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"><SymbolView name={icons.add} size={24} tintColor="white" /></Pressable>;
  }
  return <QuantityStepper
    className="absolute bottom-2 right-2 h-11 flex-row items-center rounded-full bg-primary"
    decreaseClassName="h-11 w-11 items-center justify-center"
    increaseClassName={`h-11 w-11 items-center justify-center ${soldOut ? 'opacity-40' : ''}`}
    decreaseLabel={quantity === 1 ? `Quitar ${name}` : `Disminuir cantidad de ${name}`}
    increaseLabel={`Aumentar cantidad de ${name}`}
    onDecrease={() => setQuantity(presentationId, quantity - 1)}
    onIncrease={() => add(presentationId)}
    increaseDisabled={soldOut}
    decreaseIcon={<SymbolView name={quantity === 1 ? icons.remove : icons.minus} size={18} tintColor="white" />}
    increaseIcon={<SymbolView name={icons.add} size={18} tintColor="white" />}
    value={<Text className="min-w-5 text-center text-[14px] font-bold text-white">{quantity}</Text>}
  />;
}

/** Storefront product card. It fills its parent, which decides the width (grid column or rail). */
export function ProductCard({ product }: { product: Product }) {
  const [presentationId, setPresentationId] = useState(defaultPresentation(product.presentations).id);
  const presentation = presentationById(product.presentations, presentationId);
  const availability = productAvailability(product);
  const soldOut = presentation.availability === 'Agotado';
  const openProduct = () => router.push({ pathname: '/detalle-producto', params: { productId: product.id } });

  return <View className="flex-1 overflow-hidden rounded-2xl border border-border-warm bg-white">
    <View className="relative aspect-square w-full bg-white">
      <Pressable accessibilityLabel={`Ver detalle de ${product.name}`} onPress={openProduct} className={`h-full w-full p-2 ${availability === 'Agotado' ? 'opacity-50' : ''}`}>
        <ProductImage uri={product.imageUrl} iconSize={40} className="h-full w-full rounded-xl" />
      </Pressable>
      {availability !== 'Disponible' && <Badge tone="neutral" className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px]">{availability === 'Agotado' ? 'Agotado' : 'Pocas piezas'}</Badge>}
      <AddControl presentationId={presentation.id} name={product.name} soldOut={soldOut} />
    </View>
    <View className="flex-1 justify-between gap-2.5 px-3 pb-3 pt-1">
      <Pressable accessible={false} onPress={openProduct}>
        <Text variant="display" className="text-[18px] font-extrabold leading-6 text-text-carbon">{money(presentation.priceCents)}</Text>
        <Text className="text-[11px] font-semibold leading-4 text-stock-green">{pieceLabel(presentation)}</Text>
        <Text numberOfLines={2} className="mt-0.5 min-h-9 text-[13px] font-medium leading-[18px] text-text-carbon">{product.name}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-[12px] text-text-muted">{packLabel(presentation)}</Text>
      </Pressable>
      {product.presentations.length > 1 && <PresentationSelector presentations={product.presentations} selectedId={presentation.id} onSelect={setPresentationId} label={product.name} />}
    </View>
  </View>;
}
