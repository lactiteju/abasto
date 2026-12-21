import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { useCatalog } from '@/modules/catalog/hooks/use-catalog';
import { useCartLines, useCartStore } from '@/shared/cart-store';
import { defaultPresentation, money } from '@/shared/presentations';
import { packLabel } from '@/shared/products';
import { CartIcon } from './cart-chrome';

export function CartRecommendations() {
  const { products } = useCatalog();
  const inCart = new Set(useCartLines().map(line => line.presentationId));
  const add = useCartStore(state => state.add);
  const suggestions = products.filter(product => {
    const presentation = defaultPresentation(product.presentations);
    return presentation.availability !== 'Agotado' && !inCart.has(presentation.id);
  }).slice(0, 6);
  if (suggestions.length === 0) return null;
  return <View className="mt-4"><View className="mb-2 flex-row items-center justify-between px-3"><View className="flex-row items-center gap-1.5"><CartIcon name="idea" size={18} color={palette.maizeDark} /><Text className="text-[11px] font-bold uppercase tracking-wider text-text-carbon">Surtido rápido para el mostrador</Text></View><Pressable accessibilityLabel="Ver más productos" onPress={() => router.push('/abarrotes')}><Text className="text-[12px] font-bold text-primary">Ver más</Text></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} ><View className="flex-row gap-2.5 px-3 pb-1">{suggestions.map((product) => { const presentation = defaultPresentation(product.presentations); return <View key={product.id} className="w-40 justify-between rounded-lg bg-white p-2.5 shadow-xs"><View><ProductImage uri={product.imageUrl} resizeMode="cover" className="mb-1.5 h-20 w-full rounded-sm bg-surface-container" /><Text numberOfLines={1} className="text-[11px] font-bold text-text-carbon">{product.name}</Text><Text numberOfLines={1} className="text-[12px] text-text-muted">{packLabel(presentation)}</Text><Text className="mt-0.5 text-[12px] font-bold text-primary">{money(presentation.priceCents)}</Text></View><Pressable accessibilityLabel={`Agregar ${product.name}`} onPress={() => add(presentation.id)} className="mt-2 flex-row items-center justify-center gap-1 rounded-sm bg-surface-container py-1.5"><CartIcon name="add" size={16} /><Text className="text-[11px] font-bold text-text-carbon">Agregar</Text></Pressable></View>; })}</View></ScrollView></View>;
}
