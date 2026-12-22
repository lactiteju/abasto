import type { DeliveryQuote } from '@abasto/store-contracts';
import { SymbolView } from 'expo-symbols';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { deliveryDayPhrase, formatCutoff } from '@/shared/order-labels';
import { money } from '@/shared/presentations';

/** Fee and delivery day of a quote, or why the destination is out of reach. `from` starts the distance line. */
export function QuoteResult({ quote, from, onPickup }: { quote: DeliveryQuote; from: string; onPickup: () => void }) {
  if (!quote.inRange) {
    return (
      <View className="gap-2">
        <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{from} a {quote.distanceKm} km y el reparto llega hasta {quote.maxKm} km.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Recoger en almacén" onPress={onPickup} className="h-12 items-center justify-center rounded-full bg-primary active:opacity-80">
          <Text className="text-[14px] font-bold text-white">Recoger en almacén</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="flex-row items-start gap-1 rounded-lg bg-stock-green-bg p-2">
      <SymbolView name={{ ios: 'shippingbox', android: 'local_shipping', web: 'local_shipping' }} size={20} tintColor={palette.stockGreen} />
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-bold text-stock-green">Envío {money(quote.feeCents ?? 0)}</Text>
        <Text className="text-[12px] text-text-carbon">{from} a {quote.distanceKm} km del almacén. Pagas en efectivo al repartidor.</Text>
        <Text className="mt-1 text-[14px] font-bold text-text-carbon">Te llega {deliveryDayPhrase(quote.deliveryDate)}</Text>
        <Text className="text-[12px] text-text-muted">Pide antes de las {formatCutoff(quote.cutoff)} para recibir mañana.</Text>
      </View>
    </View>
  );
}
