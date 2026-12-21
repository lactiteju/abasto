import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { money } from '@/shared/presentations';

function paymentNote({ status, delivery }: StoreOrder) {
  if (status === 'Cancelado' || status === 'Vencido') return 'No se cobró nada.';
  if (status === 'Recogido') return delivery ? 'Pagado en efectivo al recibirlo.' : 'Pagado en efectivo al recogerlo.';
  if (!delivery) return 'Pagas en efectivo al recogerlo en el almacén.';
  const tendered = delivery.cashTenderedCents ? ` Indicaste que pagarás con ${money(delivery.cashTenderedCents)}.` : '';
  return `Pagas en efectivo al recibirlo.${tendered}`;
}

export function OrderPayment({ order }: { order: StoreOrder }) {
  const fee = order.delivery?.feeCents ?? 0;
  return (
    <View className="gap-2.5 rounded-2xl border border-border-warm bg-white p-4">
      <Text variant="display" className="text-[16px] font-bold text-text-carbon">Pago</Text>
      <View className="flex-row items-center justify-between">
        <Text className="text-[13px] text-text-muted">Productos</Text>
        <Text className="text-[13px] font-semibold text-text-carbon">{money(order.totalCents - fee)}</Text>
      </View>
      {order.delivery && (
        <View className="flex-row items-center justify-between">
          <Text className="text-[13px] text-text-muted">Envío</Text>
          <Text className="text-[13px] font-semibold text-text-carbon">{money(fee)}</Text>
        </View>
      )}
      <View className="flex-row items-center justify-between border-t border-border-warm pt-2.5">
        <Text className="text-[14px] font-bold text-text-carbon">Total</Text>
        <Text variant="display" className="text-[18px] font-extrabold text-text-carbon">{money(order.totalCents)}</Text>
      </View>
      <Text className="text-[12px] text-text-muted">{paymentNote(order)}</Text>
    </View>
  );
}
