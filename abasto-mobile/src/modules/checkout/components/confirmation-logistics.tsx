import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { deliveryDayPhrase, formatPickupDate, orderCode } from '@/shared/order-labels';

/** When and where the order is received. */
export function ConfirmationLogistics({ order }: { order: StoreOrder }) {
  const { delivery } = order;
  return (
    <View className="gap-1 rounded-2xl border border-border-warm bg-white p-4">
      <Text variant="display" className="text-[16px] font-bold text-text-carbon">{delivery ? 'Entrega a domicilio' : 'Recolección en almacén'}</Text>
      <Text className="text-[14px] font-bold text-stock-green">{delivery ? `Te llega ${deliveryDayPhrase(delivery.deliveryDate)}` : `Te lo guardamos hasta el ${formatPickupDate(order.expiresAt)}`}</Text>
      <Text className="text-[14px] text-text-carbon">{delivery ? delivery.address : `Almacén ${order.warehouseName}`}</Text>
      <Text className="mt-1 text-[13px] text-text-muted">{delivery ? `Indica el folio ${orderCode(order.id)} al repartidor al recibir tu pedido.` : `Indica el folio ${orderCode(order.id)} en el almacén para que te entreguen tu pedido.`}</Text>
    </View>
  );
}
