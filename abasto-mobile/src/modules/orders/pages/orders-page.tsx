import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { StorefrontHeader } from '@/components/storefront-header';
import { BrandText as Text } from '@/components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { palette } from '@/constants/palette';
import { OrderCard } from '../components/order-card';
import { OrderTabs, type OrderTab } from '../components/order-tabs';
import { OrdersBottomNav } from '../components/orders-chrome';
import { useOrders } from '../hooks/use-orders';

export default function OrdersPage() {
  const [tab, setTab] = useState<OrderTab>('active');
  const [refreshing, setRefreshing] = useState(false);
  const orders = useOrders();
  const all = orders.data ?? [];
  const active = all.filter(order => order.status === 'Reservado');
  const shown = tab === 'active' ? active : all.filter(order => order.status !== 'Reservado');

  async function refresh() {
    setRefreshing(true);
    await orders.refetch();
    setRefreshing(false);
  }

  const empty = orders.isPending ? <StateMessage kind="loading" message="Cargando tus pedidos…" />
    : orders.isError && all.length === 0 ? <StateMessage kind="error" message="No se pudieron cargar tus pedidos." onRetry={() => void orders.refetch()} />
    : (
      <View className="items-center gap-3">
        <StateMessage kind="empty" className="self-stretch" message={tab === 'active' ? 'No tienes pedidos activos.' : 'Aún no tienes pedidos anteriores.'} />
        {tab === 'active' && (
          <Pressable accessibilityRole="button" accessibilityLabel="Ir al catálogo" onPress={() => router.push('/abarrotes')} className="h-12 items-center justify-center rounded-full bg-primary px-8 active:opacity-80">
            <Text className="font-bold text-white">Ir al catálogo</Text>
          </Pressable>
        )}
      </View>
    );

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface">
      <View className="mx-auto w-full max-w-[640px] flex-1">
        <StorefrontHeader section="Pedidos" />
        <FlatList
          data={shown}
          keyExtractor={order => order.id}
          renderItem={({ item }) => <OrderCard order={item} />}
          ListHeaderComponent={<OrderTabs tab={tab} activeCount={active.length} onChange={setTab} />}
          ListEmptyComponent={empty}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.primary} colors={[palette.primary]} />}
        />
        <OrdersBottomNav />
      </View>
    </SafeAreaView>
  );
}
