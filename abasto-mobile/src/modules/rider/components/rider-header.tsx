import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

type Props = { done: number; total: number; connection: string; onSell?: () => void; onList: () => void };

/** One floating row: progress and connection, then "Vender" and "Lista". */
export function RiderHeader({ done, total, connection, onSell, onList }: Props) {
  return <View className="flex-row items-stretch gap-2">
    <View className="min-w-0 flex-1 justify-center gap-1 rounded-2xl border border-border-warm bg-white px-3 py-2">
      <Text accessibilityLabel={`Progreso ${done} de ${total}`} variant="display" numberOfLines={1} className="text-[15px] font-extrabold text-text-carbon">
        {total ? `${done} de ${total} paradas` : 'Sin paradas'}
      </Text>
      <View className="h-1.5 overflow-hidden rounded-full bg-surface-container-low">
        <View style={{ width: `${total ? (done / total) * 100 : 0}%` }} className="h-full rounded-full bg-stock-green" />
      </View>
      <Text numberOfLines={2} className="text-[11px] font-semibold text-text-muted">{connection}</Text>
    </View>
    {onSell && <Pressable accessibilityRole="button" accessibilityLabel="Vender" onPress={onSell} className="min-h-[48px] justify-center rounded-2xl bg-stock-green px-4 active:opacity-80">
      <Text className="text-[14px] font-bold text-white">Vender</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir lista de paradas" onPress={onList} className="min-h-[48px] justify-center rounded-2xl bg-primary px-4 active:opacity-80">
      <Text className="text-[14px] font-bold text-white">Lista</Text>
    </Pressable>
  </View>;
}
