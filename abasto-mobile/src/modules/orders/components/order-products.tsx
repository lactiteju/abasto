import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { unitsLabel } from '../lib/order-summary';
import { OrderProductRow } from './order-product-row';

export function OrderProducts({ order }: { order: StoreOrder }) {
  return (
    <View className="rounded-2xl border border-border-warm bg-white px-4 pb-1 pt-4">
      <View className="flex-row items-baseline justify-between gap-2">
        <Text variant="display" className="text-[16px] font-bold text-text-carbon">Productos de tu pedido</Text>
        <Text className="text-[12px] text-text-muted">{unitsLabel(order)}</Text>
      </View>
      {order.lines.map((line, index) => (
        <OrderProductRow key={line.id} line={line} last={index === order.lines.length - 1} />
      ))}
    </View>
  );
}
