import { palette } from '@/constants/palette';
import { Pressable, TextInput, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useActiveOrders } from '@/modules/orders/hooks/use-orders';
import { formatPickupDate, orderCode } from '@/shared/order-labels';
import { Icon } from './home-chrome';

export function SearchAndStatus({ onBarcode }: { onBarcode: () => void }) {
  const active = useActiveOrders()[0];
  return <View className="gap-4 px-4 pb-2 pt-3">
    <View className="h-14 flex-row items-center gap-2 rounded-xl bg-white p-1.5 pl-4"><Icon name="search" color={palette.muted} /><TextInput placeholder="Buscar productos, marcas o categorías" placeholderTextColor={palette.muted} className="flex-1 text-home-sm text-text-carbon" /><Pressable onPress={onBarcode} accessibilityLabel="Escanear código de barras (vista de demostración)" className="h-11 w-11 items-center justify-center rounded-lg bg-surface-container"><Icon name="barcode" color={palette.carbon} size={24} /></Pressable></View>
    {active && <View className="flex-row items-center gap-3 rounded-xl bg-stock-green-bg p-3.5"><View className="h-10 w-10 items-center justify-center rounded-lg bg-tertiary-container"><Icon name="delivery" color="white" size={22} /></View><View className="min-w-0 flex-1"><View className="flex-row items-center gap-1"><View className="h-2 w-2 shrink-0 rounded-full bg-stock-green" /><Text numberOfLines={1} className="min-w-0 flex-1 text-[12px] font-bold text-stock-green">{active.delivery ? 'Reparto' : 'Apartado'} · {orderCode(active.id)}</Text></View><Text numberOfLines={1} className="mt-0.5 text-home-xs font-semibold text-text-carbon">{active.delivery ? `${active.delivery.status}${active.delivery.riderName ? ` · ${active.delivery.riderName}` : ''}` : `Recoge antes de ${formatPickupDate(active.expiresAt)}`}</Text></View><Pressable accessibilityLabel="Ver pedido" onPress={() => router.push({ pathname: '/pedido', params: { orderId: active.id } })} className="flex-row items-center justify-center rounded-lg bg-white px-3 py-1.5"><Text className="text-home-xs font-bold text-primary">Ver</Text><Text className="text-primary"> ›</Text></Pressable></View>}
  </View>;
}

export function Promotion() {
  return <View className="mx-4 mt-1 overflow-hidden rounded-xl">
    <LinearGradient colors={[palette.primaryContainer, palette.primary, palette.primaryContainer]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ padding: 16, overflow: 'hidden' }}>
      <View pointerEvents="none" className="absolute -bottom-6 -right-6 h-28 w-28 rounded-full bg-maize-gold/15" />
      <View pointerEvents="none" className="absolute -top-8 right-14 h-20 w-20 rounded-full bg-white/10" />
      <View className="flex-row items-start justify-between gap-2">
        <View className="w-[70%] shrink">
          <View className="mb-1 self-start flex-row items-center gap-1 rounded-full bg-maize-gold px-2 py-0.5"><Icon name="bolt" size={13} /><Text className="text-[11px] font-extrabold uppercase tracking-wide text-text-carbon">Apartado en bodega</Text></View>
          <Text variant="display" className="mt-0.5 text-[18px] font-bold leading-6 text-white">Aparta y recoge</Text>
          <Text className="mt-1 text-[12px] leading-4 text-on-primary-container">Elige <Text className="font-bold text-secondary-container">caja o pieza</Text> y paga en efectivo al recoger tu pedido.</Text>
        </View>
        <Pressable accessibilityLabel="Ver catálogo" onPress={() => router.push('/abarrotes')} className="mt-1 rounded-lg bg-maize-gold px-3 py-2"><Text className="text-[12px] font-bold text-text-carbon">Ver catálogo</Text></Pressable>
      </View>
    </LinearGradient>
  </View>;
}

export function DeliveryGuarantee() {
  return <View className="mx-4 mb-5 mt-5 flex-row items-center gap-3 rounded-xl bg-surface-container p-3.5"><Icon name="guarantee" color={palette.stockGreen} size={28} /><View className="flex-1"><Text className="font-bold text-text-carbon">Garantía de entrega Abarroteros</Text><Text className="text-home-sm text-text-muted">Pide antes del corte del almacén y recibe al día siguiente; el envío se calcula según tu distancia.</Text></View></View>;
}
