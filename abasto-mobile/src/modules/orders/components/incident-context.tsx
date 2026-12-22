import type { StoreOrder } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { formatClock, orderCode } from '@/shared/order-labels';
import { incidentCopy } from '../lib/incident-copy';

/** Which order is being reported and what the warehouse does about it. */
export function IncidentContext({ order }: { order: StoreOrder }) {
  const copy = incidentCopy(Boolean(order.delivery));
  return (
    <>
      <Pressable onPress={() => router.push('/pedidos')} accessibilityRole="button" accessibilityLabel={`Volver a Pedido ${orderCode(order.id)}`} className="min-h-11 justify-center">
        <Text className="font-semibold text-primary">← Volver a Pedido {orderCode(order.id)}</Text>
      </Pressable>
      <View className="gap-1 rounded-2xl border border-border-warm bg-white p-4">
        <Text variant="display" className="text-[18px] font-bold text-stock-green">Tu pedido protegido</Text>
        <Text className="text-[14px] leading-5 text-text-carbon">{copy.sameDay} El almacén revisa tu foto y te repone el producto o lo arregla contigo en persona.</Text>
      </View>
      <View className="gap-1 rounded-2xl border border-border-warm bg-white p-4">
        <Text variant="display" className="text-[16px] font-bold text-text-carbon">Pedido {orderCode(order.id)}</Text>
        <Text className="text-[12px] text-text-muted">{copy.registered}</Text>
        {order.pickedUpAt && <Text className="text-[12px] font-bold text-stock-green">{copy.when} hoy {formatClock(order.pickedUpAt)} · Pagado</Text>}
      </View>
    </>
  );
}
