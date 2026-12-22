import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { payLine } from '../lib/pay-line';

/** How much an open order pays on hand-over, with the change when known. */
export function PayLine({ order }: { order: StoreOrder }) {
  const line = payLine(order);
  if (!line) return null;
  return (
    <View className="gap-0.5 rounded-xl bg-surface-container-low px-3 py-2.5">
      <Text className="text-[14px] font-bold text-text-carbon">{line.pay}</Text>
      {line.change && <Text className="text-[13px] text-text-muted">{line.change}</Text>}
    </View>
  );
}
