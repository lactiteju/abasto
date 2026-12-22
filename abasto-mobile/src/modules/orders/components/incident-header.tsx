import type { StoreOrder } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { OrderIcon } from './orders-chrome';

export function IncidentHeader({ order }: { order?: StoreOrder }) {
  return (
    <View className="h-16 flex-row items-center gap-2 px-2">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver a pedidos" onPress={() => router.push('/pedidos')} className="h-11 w-11 items-center justify-center">
        <OrderIcon name="back" size={24} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} variant="display" className="text-[18px] font-semibold text-text-carbon">Reportar un problema</Text>
        {order && <Text className="text-[11px] text-text-muted">Almacén {order.warehouseName}</Text>}
      </View>
    </View>
  );
}
