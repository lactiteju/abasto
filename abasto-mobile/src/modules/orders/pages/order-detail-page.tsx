import { useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { useAppConfig } from '@/hooks/use-app-config';
import { formatPickupDate, orderCode } from '@/shared/order-labels';
import { OrderActions } from '../components/order-actions';
import { OrderDestination } from '../components/order-destination';
import { OrderHeader } from '../components/order-header';
import { OrderIncidents } from '../components/order-incidents';
import { OrderPayment } from '../components/order-payment';
import { OrderProducts } from '../components/order-products';
import { ReorderButton } from '../components/reorder-button';
import { OrderStatus } from '../components/order-status';
import { useOrders } from '../hooks/use-orders';

export default function OrderDetailPage() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const { features } = useAppConfig();
  const orders = useOrders();
  const order = orders.data?.find(item => item.id === orderId);

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface">
      <View className="mx-auto w-full max-w-[640px] flex-1">
        <OrderHeader title={order ? `Pedido ${orderCode(order.id)}` : 'Pedido'} subtitle={order && formatPickupDate(order.createdAt)} />
        <ScrollView showsVerticalScrollIndicator={false}>
          <View className="gap-3 p-4">
            {order ? (
              <>
                <OrderStatus order={order} />
                <OrderDestination order={order} />
                <OrderProducts order={order} />
                <OrderPayment order={order} />
                {features.incidents && <OrderIncidents orderId={order.id} />}
                <ReorderButton order={order} />
                <OrderActions key={order.id} order={order} />
              </>
            ) : orders.isPending || (orders.isFetching && !orders.isError) ? (
              <StateMessage kind="loading" message="Cargando tu pedido…" />
            ) : orders.isError ? (
              <StateMessage kind="error" message="No se pudo cargar tu pedido." onRetry={() => void orders.refetch()} />
            ) : (
              <StateMessage kind="empty" message="No encontramos ese pedido." />
            )}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
