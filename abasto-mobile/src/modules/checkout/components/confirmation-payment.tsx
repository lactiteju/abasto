import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { OrderPayment } from '@/modules/orders/components/order-payment';
import { PayLine } from '@/modules/orders/components/pay-line';

/** How much is paid, with the breakdown and the review guarantee. */
export function ConfirmationPayment({ order }: { order: StoreOrder }) {
  return (
    <View className="gap-2">
      <PayLine order={order} />
      <OrderPayment order={order} />
      {order.notes ? <Text className="px-1 text-[13px] text-text-carbon">{order.notes}</Text> : null}
      <Text className="px-1 text-[12px] leading-4 text-text-muted">
        <Text className="font-bold text-text-carbon">Garantía Abarroteros:</Text> No pagas hasta que revisas tu pedido y cotejas tu nota {order.delivery ? 'al recibirlo' : 'en el almacén'}.
      </Text>
    </View>
  );
}
