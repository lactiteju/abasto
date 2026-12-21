import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { OrderIcon } from './orders-chrome';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/pedidos'));

export function OrderHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="min-h-16 flex-row items-center gap-1 border-b border-border-warm bg-surface px-2 py-2">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={goBack} className="h-11 w-11 items-center justify-center rounded-full active:opacity-70">
        <OrderIcon name="back" size={24} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text variant="display" numberOfLines={1} className="text-[18px] font-bold text-text-carbon">{title}</Text>
        {subtitle && <Text numberOfLines={1} className="text-[12px] text-text-muted">{subtitle}</Text>}
      </View>
    </View>
  );
}
