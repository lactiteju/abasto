import type { StoreOrder } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useAppConfig } from '@/hooks/use-app-config';
import { errorMessage } from '@/lib/api/client';
import { canReportIncident, orderCode } from '@/shared/order-labels';
import { useCancelOrder } from '../hooks/use-orders';

/** Cancel (while the order allows it) and report a problem. */
export function OrderActions({ order }: { order: StoreOrder }) {
  const { features } = useAppConfig();
  const cancel = useCancelOrder();
  const [confirming, setConfirming] = useState(false);
  // The cancel window (cutoff before delivery) is judged when the screen opens; the server enforces it.
  const [openedAt] = useState(() => Date.now());
  const cancelable =
    order.status === 'Reservado' &&
    (!order.delivery || (order.delivery.status === 'Pendiente' && new Date(order.delivery.cancelableUntil).getTime() > openedAt));
  const reportable = features.incidents && canReportIncident(order);

  return (
    <>
      {reportable && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reportar un problema"
          onPress={() => router.push({ pathname: '/reporte-incidencias', params: { orderId: order.id } })}
          className="h-12 items-center justify-center rounded-full bg-primary active:opacity-80">
          <Text className="text-[15px] font-bold text-white">Reportar un problema</Text>
        </Pressable>
      )}
      {cancelable && !confirming && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar apartado"
          onPress={() => setConfirming(true)}
          className="h-12 items-center justify-center rounded-full border border-border-warm active:opacity-70">
          <Text className="text-[14px] font-bold text-text-carbon">Cancelar apartado</Text>
        </Pressable>
      )}
      {cancelable && confirming && (
        <View className="gap-3 rounded-2xl border border-border-warm bg-white p-4">
          <View>
            <Text variant="display" className="text-[16px] font-bold text-text-carbon">¿Cancelar {orderCode(order.id)}?</Text>
            <Text className="text-[13px] text-text-muted">Liberaremos los productos apartados.</Text>
          </View>
          {cancel.isError && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{errorMessage(cancel.error)}</Text>}
          <View className="flex-row gap-2">
            <Pressable accessibilityRole="button" accessibilityLabel="Conservar apartado" onPress={() => setConfirming(false)} className="h-12 flex-1 items-center justify-center rounded-full border border-border-warm active:opacity-70">
              <Text className="font-bold text-text-carbon">Conservar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sí, cancelar apartado"
              disabled={cancel.isPending}
              onPress={() => cancel.mutate(order.id, { onSuccess: () => setConfirming(false) })}
              className={`h-12 flex-1 items-center justify-center rounded-full bg-primary active:opacity-80 ${cancel.isPending ? 'opacity-60' : ''}`}>
              <Text className="font-bold text-white">{cancel.isPending ? 'Cancelando…' : 'Sí, cancelar'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}
