import { Pressable, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { router } from 'expo-router';
import { money } from '@/shared/presentations';
import { CartIcon } from './cart-chrome';

const totalLabel = (totalCents: number | null) => (totalCents === null ? '…' : money(totalCents));

export function CartSummary({ totalCents, count }: { totalCents: number | null; count: number }) {
  return <View className="gap-3 px-4">
    <View className="gap-2.5 rounded-2xl border border-border-warm bg-white p-4">
      <Text variant="display" className="text-[16px] font-bold text-text-carbon">Resumen</Text>
      <View className="flex-row items-center justify-between"><Text className="text-[13px] text-text-muted">Productos ({count})</Text><Text className="text-[13px] font-semibold text-text-carbon">{totalLabel(totalCents)}</Text></View>
      <View className="flex-row items-center justify-between"><Text className="text-[13px] text-text-muted">Recolección en almacén</Text><Text className="text-[13px] font-bold text-stock-green">Gratis</Text></View>
      <View className="flex-row items-center justify-between border-t border-border-warm pt-2.5"><Text className="text-[14px] font-bold text-text-carbon">Total</Text><Text variant="display" className="text-[18px] font-extrabold text-text-carbon">{totalLabel(totalCents)}</Text></View>
    </View>
    <Text className="px-1 text-[12px] leading-4 text-text-muted">Si un producto llega con merma o caducidad corta, te reponemos el 100% de inmediato.</Text>
  </View>;
}

/** Fixed above the tab bar, so the total and the next step are always in reach. */
export function CartCheckoutBar({ totalCents, disabled }: { totalCents: number | null; disabled: boolean }) {
  return <View className="flex-row items-center gap-4 border-t border-border-warm bg-white px-4 py-3">
    <View><Text className="text-[12px] text-text-muted">Total</Text><Text variant="display" className="text-[20px] font-extrabold leading-6 text-text-carbon">{totalLabel(totalCents)}</Text></View>
    <Pressable accessibilityLabel="Continuar al Checkout" disabled={disabled} onPress={() => router.push('/checkout')} className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-primary ${disabled ? 'opacity-40' : ''}`}><Text className="text-[15px] font-bold text-white">Continuar</Text><CartIcon name="arrow" size={18} color="white" /></Pressable>
  </View>;
}
