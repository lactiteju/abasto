import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { useMe } from '@/modules/account/hooks/use-me';
import { CartBottomNav, CartHeader, CartIcon } from '../components/cart-chrome';
import { CartItems } from '../components/cart-items';
import { CartRecommendations } from '../components/cart-recommendations';
import { CartCheckoutBar, CartSummary } from '../components/cart-summary';
import { useCart } from '../hooks/use-cart';

export default function CartPage() {
  const me = useMe();
  const cart = useCart();
  const { lines, count, totalCents, warehouse } = cart;
  const empty = !cart.isPending && lines.length === 0;
  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><CartHeader /><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}><View className="flex-row items-center justify-between px-3 pb-2 pt-3"><View className="flex-row items-center gap-2"><Text variant="display" className="text-[20px] font-bold text-text-carbon">Mi Carrito</Text><Text className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-bold text-text-carbon">{count} {count === 1 ? 'bulto' : 'bultos'}</Text></View><View className="flex-row items-center gap-1 rounded-full bg-surface-container-low px-2.5 py-1"><CartIcon name="store" size={16} color={palette.primary} /><Text numberOfLines={1} className="max-w-[160px] text-[11px] font-bold text-text-carbon">{me.data?.customerName ?? ''}</Text></View></View><View className="mx-3 mb-3 flex-row items-center gap-2.5 rounded-lg bg-stock-green-bg p-3"><View className="h-7 w-7 items-center justify-center rounded-full bg-stock-green"><CartIcon name="shipping" size={18} color="white" /></View><View className="min-w-0 flex-1"><View className="flex-row justify-between gap-1"><Text className="text-[12px] font-bold text-stock-green">¡Apartado sin costo!</Text><Text className="text-[11px] text-stock-green">Sin mínimo</Text></View><Text numberOfLines={1} className="text-[12px] text-text-carbon">Recoges tu pedido y pagas en efectivo</Text></View></View><View className="mx-3 mb-6 flex-row items-center justify-between gap-2 rounded-lg bg-surface-container-low p-2.5"><View className="min-w-0 flex-row items-center gap-2"><CartIcon name="calendar" color={palette.primary} /><View><Text className="text-[11px] text-text-muted">Almacén de recolección</Text><Text className="text-[12px] font-bold text-text-carbon">{warehouse?.name ?? '—'}</Text></View></View><Text className="rounded-full bg-white px-2 py-1 text-[11px] font-extrabold uppercase text-stock-green">Efectivo</Text></View>
    {cart.isPending ? <View className="px-3"><StateMessage kind="loading" message="Cargando tu carrito…" /></View>
      : cart.error ? <View className="px-3"><StateMessage kind="error" message="No se pudo actualizar tu carrito." onRetry={cart.refetch} /></View>
      : empty ? <View className="gap-3 px-3"><StateMessage kind="empty" message="Tu carrito está vacío. Agrega productos del catálogo para apartarlos." /><Pressable accessibilityLabel="Ir al catálogo" onPress={() => router.push('/abarrotes')} className="items-center rounded-lg bg-primary py-3"><Text className="font-bold text-white">Ir al catálogo</Text></Pressable></View>
      : <CartItems lines={lines} previewLine={cart.previewLine} />}
    <CartRecommendations />{!empty && !cart.isPending && <CartSummary totalCents={totalCents} count={count} />}{!empty && <CartCheckoutBar totalCents={totalCents} disabled={cart.hasUnavailable || totalCents === null || !!cart.error} />}</ScrollView><CartBottomNav /></View></SafeAreaView>;
}
