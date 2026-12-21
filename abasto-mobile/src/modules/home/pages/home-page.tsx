import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductGrid } from '@/components/product-grid';
import { StateMessage } from '@/components/ui/StateMessage';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { useStorefront } from '@/modules/catalog/hooks/use-storefront';
import { HomeBottomNav, HomeHeader } from '../components/home-chrome';
import { DeliveryGuarantee, Promotion, SearchAndStatus } from '../components/home-highlights';
import { Heading, MainCategories, RepeatPurchases } from '../components/home-products';

export default function HomePage() {
  const { products, categories, isPending, error, refetch } = useStorefront();
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function notify(message: string) {
    if (timer.current) clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(null), 1800);
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <View className="mx-auto w-full max-w-[640px] flex-1 bg-surface">
      <HomeHeader />
      <ProductGrid
        products={products}
        header={<View className="pb-1">
          <SearchAndStatus onBarcode={() => notify('Iniciando cámara para escanear...')} />
          <Promotion />
          <MainCategories categories={categories} />
          <RepeatPurchases />
          <View className="mt-6"><Heading title="Productos destacados" icon="bolt" /></View>
        </View>}
        empty={<View className="px-4">{isPending ? <StateMessage kind="loading" message="Cargando productos…" />
          : error ? <StateMessage kind="error" message="No se pudieron cargar los productos." onRetry={() => void refetch()} />
          : <StateMessage kind="empty" message="Este almacén aún no tiene productos en la tienda." />}</View>}
        footer={<DeliveryGuarantee />}
      />
      {toast && <View accessibilityRole="alert" className="absolute bottom-20 self-center rounded-xl bg-text-carbon px-5 py-3"><Text className="text-home-sm font-semibold text-white">{toast}</Text></View>}
      <HomeBottomNav />
    </View>
  </SafeAreaView>;
}
