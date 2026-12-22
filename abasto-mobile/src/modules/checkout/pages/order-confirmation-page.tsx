import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { palette } from '@/constants/palette';
import { OrderProducts } from '@/modules/orders/components/order-products';
import { useOrders } from '@/modules/orders/hooks/use-orders';
import { ConfirmationActions } from '../components/confirmation-actions';
import { ConfirmationLogistics } from '../components/confirmation-logistics';
import { ConfirmationPayment } from '../components/confirmation-payment';
import { ConfirmationSummary } from '../components/confirmation-summary';

export default function OrderConfirmationPage() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const orders = useOrders();
  const order = orders.data?.find(item => item.id === orderId);

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface">
      <View className="mx-auto w-full max-w-[640px] flex-1">
        <View className="h-14 flex-row items-center justify-end px-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={() => router.replace('/pedidos')} className="h-11 w-11 items-center justify-center">
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={24} tintColor={palette.carbon} />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View className="gap-3 px-4 pb-8">
            {order ? (
              <>
                <ConfirmationSummary order={order} />
                <ConfirmationLogistics order={order} />
                <ConfirmationPayment order={order} />
                <OrderProducts order={order} />
              </>
            ) : orders.isPending ? (
              <StateMessage kind="loading" message="Cargando tu pedido…" />
            ) : orders.isError ? (
              <StateMessage kind="error" message="No se pudo cargar tu pedido." onRetry={() => void orders.refetch()} />
            ) : (
              <StateMessage kind="empty" message="No encontramos ese pedido." />
            )}
            <ConfirmationActions orderId={order?.id} />
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
