import type { StoreOrder } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { useCartStore } from '@/shared/cart-store';
import { orderCode } from '@/shared/order-labels';
import { canReorder, reorderLines } from '../lib/reorder';

/** "Volver a pedir": fills the cart of the order's warehouse with its products and opens it. */
export function ReorderButton({ order }: { order: StoreOrder }) {
  const { warehouses } = useWarehouses();
  const stockUp = useCartStore(state => state.stockUp);
  if (!canReorder(order, warehouses)) return null;

  function reorder() {
    stockUp(order.warehouseId, reorderLines(order.lines));
    router.push('/carrito');
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Volver a pedir ${orderCode(order.id)}`}
      onPress={reorder}
      className="h-12 items-center justify-center rounded-full border border-primary bg-white active:opacity-70">
      <Text className="text-[14px] font-bold text-primary">Volver a pedir</Text>
    </Pressable>
  );
}
