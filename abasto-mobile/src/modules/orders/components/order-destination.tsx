import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { OrderIcon } from './orders-chrome';

/** Where the order is delivered, or the warehouse where it is picked up. */
export function OrderDestination({ order }: { order: StoreOrder }) {
  const { delivery } = order;
  return (
    <View className="gap-2 rounded-2xl border border-border-warm bg-white p-4">
      <Text variant="display" className="text-[16px] font-bold text-text-carbon">{delivery ? 'Dirección de entrega' : 'Recolección en almacén'}</Text>
      <View className="flex-row gap-3">
        <OrderIcon name={delivery ? 'pin' : 'store'} color={palette.muted} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-[14px] font-semibold text-text-carbon">{delivery ? delivery.address : `Almacén ${order.warehouseName}`}</Text>
          {delivery && <Text numberOfLines={1} className="text-[13px] text-text-muted">Tel. {delivery.phone}</Text>}
          {delivery?.references ? <Text className="text-[13px] text-text-muted">Referencias: {delivery.references}</Text> : null}
        </View>
      </View>
    </View>
  );
}
