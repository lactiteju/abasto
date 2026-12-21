import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { money } from '@/shared/presentations';

export function OrderProductRow({ line, last }: { line: StoreOrder['lines'][number]; last: boolean }) {
  return (
    <View className={`flex-row gap-3 py-3 ${last ? '' : 'border-b border-border-warm'}`}>
      <View className="h-14 w-14 overflow-hidden rounded-xl border border-border-warm bg-white">
        <ProductImage uri={line.imageUrl ?? null} iconSize={22} className="h-full w-full" />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-semibold leading-[18px] text-text-carbon">{line.productName}</Text>
        <Text className="mt-0.5 text-[12px] text-text-muted">{line.quantity} × {line.presentationName}</Text>
        {line.quantity > 1 && <Text className="text-[12px] text-text-muted">{money(line.unitPriceCents)} c/u</Text>}
      </View>
      <Text variant="display" className="text-[14px] font-bold text-text-carbon">{money(line.lineTotalCents)}</Text>
    </View>
  );
}
