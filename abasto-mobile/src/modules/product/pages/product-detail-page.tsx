import { palette } from '@/constants/palette';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { useCatalog } from '@/modules/catalog/hooks/use-catalog';
import { ProductHeader, ProductIcon } from '../components/product-chrome';
import { ProductPricing, ProductUnits, ProductLogistics } from '../components/product-details';
import { ProductGallery } from '../components/product-gallery';
import { ProductOrderBar } from '../components/product-order-bar';
import { defaultPresentation, presentationById } from '@/shared/presentations';
import { productAvailability } from '@/shared/products';

export default function ProductDetailPage() {
  const { productId } = useLocalSearchParams<{ productId?: string }>();
  const { products, warehouse, isPending, error, refetch } = useCatalog();
  const product = products.find(item => item.id === productId);
  const [presentationId, setPresentationId] = useState<string | null>(null);

  if (!product) {
    return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><ProductHeader /><View className="px-4 pt-4">
      {isPending ? <StateMessage kind="loading" message="Cargando producto…" />
        : error && products.length === 0 ? <StateMessage kind="error" message="No se pudo cargar el producto." onRetry={() => void refetch()} />
        : <View className="gap-3"><StateMessage kind="empty" message="Este producto ya no está disponible." /><Pressable accessibilityLabel="Ir al catálogo" onPress={() => router.replace('/abarrotes')} className="items-center rounded-lg bg-primary py-3"><Text className="font-bold text-white">Ir al catálogo</Text></Pressable></View>}
    </View></View></SafeAreaView>;
  }

  const presentation = presentationById(product.presentations, presentationId ?? defaultPresentation(product.presentations).id);
  const warehouseName = warehouse?.name ?? 'el almacén';
  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><ProductHeader /><ScrollView showsVerticalScrollIndicator={false}><View className="px-3 pb-1 pt-2"><View className="flex-row items-center gap-1.5"><Text className="text-[12px] text-text-muted">Catálogo</Text><ProductIcon name="next" size={14} color={palette.muted} /><Text className="text-[11px] font-bold text-text-carbon">{product.category}</Text></View>{product.brand ? <View className="mt-2 flex-row items-center justify-between gap-2"><View className="min-w-0 flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1"><ProductIcon name="verified" size={14} color={palette.primary} /><Text numberOfLines={1} className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{product.brand}</Text></View></View> : null}</View><View className="px-3 pb-2 pt-1"><Text variant="display" className="text-[24px] font-bold leading-8 text-text-carbon">{product.name}</Text>{product.description ? <Text className="mt-0.5 text-[14px] leading-5 text-text-muted">{product.description}</Text> : null}</View><ProductGallery imageUrl={product.imageUrl} availability={productAvailability(product)} warehouseName={warehouseName} /><ProductPricing presentation={presentation} /><ProductUnits presentations={product.presentations} selectedId={presentation.id} onSelect={setPresentationId} label={product.name} /><ProductLogistics presentations={product.presentations} warehouseName={warehouseName} /></ScrollView><ProductOrderBar presentation={presentation} /></View></SafeAreaView>;
}
