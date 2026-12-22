import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

export function ConfirmationActions({ orderId }: { orderId?: string }) {
  return (
    <View className="gap-2">
      <Pressable accessibilityRole="button" accessibilityLabel="Ver detalles del pedido" onPress={() => router.push(orderId ? { pathname: '/pedido', params: { orderId } } : '/pedidos')} className="h-12 items-center justify-center rounded-full bg-primary active:opacity-80">
        <Text className="text-[15px] font-bold text-white">Ver detalles del pedido</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Seguir comprando" onPress={() => router.push('/abarrotes')} className="h-12 items-center justify-center rounded-full border border-border-warm bg-white active:opacity-70">
        <Text className="text-[14px] font-bold text-text-carbon">Seguir comprando</Text>
      </Pressable>
    </View>
  );
}
