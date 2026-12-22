import type { StoreOrder } from '@abasto/store-contracts';
import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { confirmationBadge, confirmationLead, orderCode } from '@/shared/order-labels';

/** What happened: the order is in, with its folio. */
export function ConfirmationSummary({ order }: { order: StoreOrder }) {
  const delivery = Boolean(order.delivery);
  return (
    <View className="items-center gap-2 rounded-2xl border border-border-warm bg-white p-4">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-stock-green">
        <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={30} tintColor="white" />
      </View>
      <Text variant="display" className="text-[22px] font-bold text-text-carbon">Pedido confirmado</Text>
      <Text className="text-center text-[14px] text-text-muted">{confirmationLead(delivery)}</Text>
      <Text variant="display" className="text-[18px] font-bold text-text-carbon">Folio {orderCode(order.id)}</Text>
      <Text className="text-[12px] font-bold text-stock-green">{confirmationBadge(delivery, order.warehouseName)}</Text>
    </View>
  );
}
