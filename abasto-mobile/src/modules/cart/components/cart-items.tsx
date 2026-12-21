import { View } from 'react-native';
import { QuantityStepper } from '../../../components/ui/QuantityStepper';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { useCartStore } from '@/shared/cart-store';
import { money, pieceLabel, unitName } from '@/shared/presentations';
import { packLabel } from '@/shared/products';
import { CartIcon } from './cart-chrome';
import type { useCart } from '../hooks/use-cart';

type Cart = ReturnType<typeof useCart>;

export function CartItems({ lines, previewLine }: { lines: Cart['lines']; previewLine: Cart['previewLine'] }) {
  const setQuantity = useCartStore(state => state.setQuantity);
  const add = useCartStore(state => state.add);
  const switchPresentation = useCartStore(state => state.switchPresentation);
  return <View className="gap-3 px-3">{lines.map(({ product, presentation, quantity }) => {
    const priced = previewLine(presentation.id);
    const unitCents = priced?.unitPriceCents ?? presentation.priceCents;
    const unavailable = !!priced && priced.lineTotalCents == null;
    return <View key={presentation.id} className="gap-2 rounded-lg bg-white px-3 pb-4 pt-3 shadow-xs"><View className="flex-row justify-between gap-2"><View className="min-w-0 flex-1 flex-row gap-3"><ProductImage uri={product.imageUrl} resizeMode="cover" iconSize={24} className="h-16 w-16 rounded-md bg-surface-container" /><View className="min-w-0 flex-1"><Text variant="display" numberOfLines={1} className="text-[18px] font-semibold leading-6 text-text-carbon">{product.name}</Text><Text className="text-[12px] text-text-muted">{packLabel(product.presentations.find(p => p.isDefault) ?? product.presentations[0])}</Text><View className="mt-1 flex-row items-center gap-1.5"><Text className="rounded-sm bg-stock-green-bg px-1.5 py-0.5 text-[11px] font-extrabold text-stock-green">{presentation.name} · {pieceLabel(presentation)}</Text></View></View></View></View><PresentationSelector presentations={product.presentations} selectedId={presentation.id} onSelect={id => switchPresentation(presentation.id, id)} label={product.name} />{unavailable && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">No disponible en este almacén. Quítalo para continuar.</Text>}<View className="flex-row items-center justify-between pt-2"><QuantityStepper className="flex-row items-center rounded-lg bg-surface-container p-0.5" decreaseClassName="h-9 w-9 items-center justify-center" increaseClassName="h-9 w-9 items-center justify-center" decreaseLabel={`Reducir ${product.name}`} increaseLabel={`Aumentar ${product.name}`} onDecrease={() => setQuantity(presentation.id, quantity - 1)} onIncrease={() => add(presentation.id)} decreaseIcon={<CartIcon name="minus" size={18} />} increaseIcon={<CartIcon name="add" size={18} />} value={<Text variant="display" className="w-8 text-center text-[18px] font-semibold text-text-carbon">{quantity}</Text>} /><View className="items-end"><Text variant="display" className="text-[22px] font-extrabold leading-[26px] text-text-carbon">{money(priced?.lineTotalCents ?? presentation.priceCents * quantity)}</Text><Text className="text-[12px] text-text-muted">{money(unitCents)} c/{unitName(presentation)}</Text></View></View></View>;
  })}</View>;
}
