import { palette } from '@/constants/palette';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { CartBottomNav, CartHeader, CartIcon } from '../components/cart-chrome';
import { CartItems, cartTotalCents, initialCartLines } from '../components/cart-items';
import { CartRecommendations } from '../components/cart-recommendations';
import { CartCheckoutBar, CartSummary } from '../components/cart-summary';

export default function CartPage() {
  const [lines, setLines] = useState(initialCartLines);
  const totalCents = cartTotalCents(lines);
  const selectPresentation = (name: string, presentationId: string) => setLines(current => current.map(line => line.name === name ? { ...line, presentationId } : line));
  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><CartHeader /><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}><View className="flex-row items-center justify-between px-3 pb-2 pt-3"><View className="flex-row items-center gap-2"><Text variant="display" className="text-[20px] font-bold text-text-carbon">Mi Carrito</Text><Text className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-bold text-text-carbon">4 bultos</Text></View><View className="flex-row items-center gap-1 rounded-full bg-surface-container-low px-2.5 py-1"><CartIcon name="store" size={16} color={palette.primary} /><Text className="text-[11px] font-bold text-text-carbon">Abarrotes Lupita</Text></View></View><View className="mx-3 mb-3 flex-row items-center gap-2.5 rounded-lg bg-stock-green-bg p-3"><View className="h-7 w-7 items-center justify-center rounded-full bg-stock-green"><CartIcon name="shipping" size={18} color="white" /></View><View className="min-w-0 flex-1"><View className="flex-row justify-between gap-1"><Text className="text-[12px] font-bold text-stock-green">¡Envío unificado sin costo!</Text><Text className="text-[11px] text-stock-green">Mín. $1,200</Text></View><Text numberOfLines={1} className="text-[12px] text-text-carbon">Tus productos llegarán juntos en una sola entrega</Text></View></View><View className="mx-3 mb-6 flex-row items-center justify-between gap-2 rounded-lg bg-surface-container-low p-2.5"><View className="min-w-0 flex-row items-center gap-2"><CartIcon name="calendar" color={palette.primary} /><View><Text className="text-[11px] text-text-muted">Ventana logística de entrega</Text><Text className="text-[12px] font-bold text-text-carbon">Mañana · 10:00 a 14:00 hrs</Text></View></View><Text className="rounded-full bg-white px-2 py-1 text-[11px] font-extrabold uppercase text-stock-green">Confirmado</Text></View><CartItems lines={lines} onSelectPresentation={selectPresentation} /><CartRecommendations /><CartSummary totalCents={totalCents} /><CartCheckoutBar totalCents={totalCents} /></ScrollView><CartBottomNav /></View></SafeAreaView>;
}
