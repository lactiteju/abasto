import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { QuantityStepper } from '../../../components/ui/QuantityStepper';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { useCartStore } from '@/shared/cart-store';
import { money, unitName } from '@/shared/presentations';
import { packLabel } from '@/shared/products';
import { CartIcon } from './cart-chrome';
import type { useCart } from '../hooks/use-cart';

type Cart = ReturnType<typeof useCart>;

function CartItem({ line, priced, last }: { line: Cart['lines'][number]; priced: ReturnType<Cart['previewLine']>; last: boolean }) {
  const setQuantity = useCartStore(state => state.setQuantity);
  const add = useCartStore(state => state.add);
  const switchPresentation = useCartStore(state => state.switchPresentation);
  const { product, presentation, quantity } = line;
  const unitCents = priced?.unitPriceCents ?? presentation.priceCents;
  const unavailable = !!priced && priced.lineTotalCents == null;
  const openProduct = () => router.push({ pathname: '/detalle-producto', params: { productId: product.id } });

  return <View className={`flex-row gap-3 p-3 ${last ? '' : 'border-b border-border-warm'}`}>
    <Pressable accessibilityLabel={`Ver detalle de ${product.name}`} onPress={openProduct} className="h-24 w-24 overflow-hidden rounded-xl border border-border-warm bg-white p-1">
      <ProductImage uri={product.imageUrl} iconSize={28} className="h-full w-full rounded-lg" />
    </Pressable>
    <View className="min-w-0 flex-1 justify-between gap-2">
      <View className="flex-row items-start gap-2">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={2} className="text-[14px] font-semibold leading-[18px] text-text-carbon">{product.name}</Text>
          <Text numberOfLines={1} className="mt-0.5 text-[12px] text-text-muted">{packLabel(presentation)}</Text>
        </View>
        <View className="items-end">
          <Text variant="display" className="text-[16px] font-extrabold text-text-carbon">{money(priced?.lineTotalCents ?? presentation.priceCents * quantity)}</Text>
          {quantity > 1 && <Text className="text-[11px] text-text-muted">{money(unitCents)} c/{unitName(presentation)}</Text>}
        </View>
      </View>
      {unavailable && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">No disponible en este almacén. Quítalo para continuar.</Text>}
      <View className="flex-row items-center justify-between gap-1.5">
        {product.presentations.length > 1
          ? <PresentationSelector presentations={product.presentations} selectedId={presentation.id} onSelect={id => switchPresentation(presentation.id, id)} label={product.name} className="w-28" />
          : <View />}
        <QuantityStepper
          className="h-9 flex-row items-center rounded-full border border-border-warm bg-white"
          decreaseClassName="h-9 w-8 items-center justify-center"
          increaseClassName="h-9 w-8 items-center justify-center"
          decreaseLabel={quantity === 1 ? `Quitar ${product.name}` : `Reducir ${product.name}`}
          increaseLabel={`Aumentar ${product.name}`}
          onDecrease={() => setQuantity(presentation.id, quantity - 1)}
          onIncrease={() => add(presentation.id)}
          decreaseIcon={<CartIcon name={quantity === 1 ? 'remove' : 'minus'} size={18} color={palette.primary} />}
          increaseIcon={<CartIcon name="add" size={18} color={palette.primary} />}
          value={<Text accessibilityLabel={`${quantity} ${unitName(presentation, quantity)}`} className="min-w-6 text-center text-[14px] font-bold text-text-carbon">{quantity}</Text>}
        />
      </View>
    </View>
  </View>;
}

export function CartItems({ lines, previewLine }: { lines: Cart['lines']; previewLine: Cart['previewLine'] }) {
  return <View className="overflow-hidden rounded-2xl border border-border-warm bg-white">
    {lines.map((line, index) => <CartItem key={line.presentation.id} line={line} priced={previewLine(line.presentation.id)} last={index === lines.length - 1} />)}
  </View>;
}
