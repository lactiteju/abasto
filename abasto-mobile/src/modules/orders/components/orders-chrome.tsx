import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { useCartCount } from '@/shared/cart-store';
import { useActiveOrders } from '../hooks/use-orders';

const icons = {
  home: { ios: 'house', android: 'home', web: 'home' },
  catalog: { ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view' },
  orders: { ios: 'receipt', android: 'receipt_long', web: 'receipt_long' },
  cart: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' },
  storefront: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  calendar: { ios: 'calendar', android: 'calendar_clock', web: 'calendar_clock' },
  truck: { ios: 'shippingbox.fill', android: 'local_shipping', web: 'local_shipping' },
  store: { ios: 'storefront', android: 'store', web: 'store' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  cancel: { ios: 'xmark', android: 'close', web: 'close' },
  expired: { ios: 'exclamationmark.triangle', android: 'report_problem', web: 'report_problem' },
  pin: { ios: 'mappin', android: 'location_on', web: 'location_on' },
} as const satisfies Record<string, React.ComponentProps<typeof SymbolView>['name']>;

export type OrderIconName = keyof typeof icons;

export function OrderIcon({ name, size = 20, color = palette.carbon }: { name: OrderIconName; size?: number; color?: string }) {
  return <SymbolView name={icons[name]} size={size} tintColor={color} />;
}

const tabs = [
  { label: 'Inicio', icon: 'home', href: '/' },
  { label: 'Catálogo', icon: 'catalog', href: '/abarrotes' },
  { label: 'Pedidos', icon: 'orders', href: '/pedidos' },
  { label: 'Carrito', icon: 'cart', href: '/carrito' },
  { label: 'Cuenta', icon: 'storefront', href: '/cuenta' },
] as const;

/** Bottom tabs; `current` marks the open one. */
export function OrdersBottomNav({ current = 'Pedidos' }: { current?: (typeof tabs)[number]['label'] }) {
  const cartCount = useCartCount();
  const hasActiveOrders = useActiveOrders().length > 0;
  return (
    <View className="h-16 flex-row items-center justify-around border-t border-border-warm bg-surface px-3">
      {tabs.map(tab => {
        const selected = tab.label === current;
        return (
          <Pressable key={tab.label} accessibilityLabel={tab.label} accessibilityState={{ selected }} onPress={() => router.push(tab.href)} className="h-14 w-14 items-center justify-center gap-0.5 active:opacity-70">
            <View>
              <OrderIcon name={tab.icon} size={24} color={selected ? palette.primary : palette.muted} />
              {tab.label === 'Pedidos' && hasActiveOrders && <View className="absolute -right-1 top-0 h-2 w-2 rounded-full bg-stock-green" />}
              {tab.label === 'Carrito' && cartCount > 0 && (
                <View className="absolute -right-2 -top-1 rounded-full bg-maize-gold px-1">
                  <Text className="text-[11px] font-bold">{cartCount}</Text>
                </View>
              )}
            </View>
            <Text className={selected ? 'text-[11px] font-bold text-primary' : 'text-[11px] text-text-muted'}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
