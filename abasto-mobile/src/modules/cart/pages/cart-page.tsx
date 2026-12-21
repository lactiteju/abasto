import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductGrid } from '@/components/product-grid';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { CartBottomNav, CartHeader, CartIcon } from '../components/cart-chrome';
import { CartItems } from '../components/cart-items';
import { CartCheckoutBar, CartSummary } from '../components/cart-summary';
import { useCart } from '../hooks/use-cart';
import { useCartSuggestions } from '../hooks/use-cart-suggestions';

function PickupInfo({ warehouseName }: { warehouseName: string }) {
  return <View className="flex-row items-center gap-3 rounded-2xl bg-stock-green-bg px-3.5 py-3">
    <CartIcon name="store" size={22} color={palette.stockGreen} />
    <View className="min-w-0 flex-1">
      <Text numberOfLines={1} className="text-[13px] font-bold text-text-carbon">Recoge en almacén {warehouseName}</Text>
      <Text numberOfLines={1} className="text-[12px] text-stock-green">Sin costo ni mínimo · Pagas en efectivo</Text>
    </View>
  </View>;
}

function EmptyCart() {
  return <View className="items-center gap-3 px-6 py-12">
    <View className="h-20 w-20 items-center justify-center rounded-full bg-surface-container"><CartIcon name="cart" size={36} color={palette.primary} /></View>
    <Text variant="display" className="text-[18px] font-bold text-text-carbon">Tu carrito está vacío</Text>
    <Text className="text-center text-[13px] text-text-muted">Agrega productos del catálogo para apartarlos.</Text>
    <Pressable accessibilityLabel="Ir al catálogo" onPress={() => router.push('/abarrotes')} className="mt-1 h-12 items-center justify-center rounded-full bg-primary px-8"><Text className="font-bold text-white">Ir al catálogo</Text></Pressable>
  </View>;
}

export default function CartPage() {
  const cart = useCart();
  const suggestions = useCartSuggestions();
  const { lines, count, totalCents, warehouse } = cart;
  const hasLines = !cart.isPending && lines.length > 0;

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <View className="mx-auto w-full max-w-[640px] flex-1">
      <CartHeader />
      <ProductGrid
        products={suggestions}
        header={<View className="gap-4 pb-3 pt-4">
          <View className="flex-row items-baseline gap-2 px-4">
            <Text variant="display" className="text-[22px] font-bold text-text-carbon">Mi carrito</Text>
            {count > 0 && <Text className="text-[13px] text-text-muted">{count} {count === 1 ? 'bulto' : 'bultos'}</Text>}
          </View>
          {cart.isPending ? <View className="px-4"><StateMessage kind="loading" message="Cargando tu carrito…" /></View>
            : cart.error ? <View className="px-4"><StateMessage kind="error" message="No se pudo actualizar tu carrito." onRetry={cart.refetch} /></View>
            : !hasLines ? <EmptyCart />
            : <View className="gap-3 px-4"><CartItems lines={lines} previewLine={cart.previewLine} /><PickupInfo warehouseName={warehouse?.name ?? ''} /></View>}
          {hasLines && <CartSummary totalCents={totalCents} count={count} />}
          {suggestions.length > 0 && <Text variant="display" className="px-4 pt-2 text-[18px] font-bold text-text-carbon">Agrega a tu pedido</Text>}
        </View>}
      />
      {hasLines && <CartCheckoutBar totalCents={totalCents} disabled={cart.hasUnavailable || totalCents === null || !!cart.error} />}
      <CartBottomNav />
    </View>
  </SafeAreaView>;
}
