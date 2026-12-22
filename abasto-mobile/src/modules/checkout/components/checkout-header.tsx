import { router } from 'expo-router';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { IconButton } from '@/components/ui/IconButton';
import { palette } from '@/constants/palette';
import { Icon } from './checkout-ui';

export function CheckoutHeader({ customerName, cartCount }: { customerName: string; cartCount: number }) {
  return (
    <View className="h-16 flex-row items-center justify-between gap-2 bg-surface px-3 shadow-xs">
      <View className="min-w-0 flex-1 flex-row items-center gap-1">
        <IconButton accessibilityLabel="Volver al carrito" onPress={() => router.push('/carrito')}>
          <Icon name="back" color={palette.carbon} size={24} />
        </IconButton>
        <View className="min-w-0 flex-1">
          <Text variant="display" numberOfLines={1} className="text-[18px] font-semibold text-text-carbon">Confirma tu pedido</Text>
          <Text numberOfLines={1} className="text-[11px] font-bold text-text-muted">{customerName}</Text>
        </View>
      </View>
      <IconButton accessibilityLabel={`Carrito de compras, ${cartCount} artículos`} onPress={() => router.push('/carrito')}>
        <Icon name="cart" color={palette.carbon} size={22} />
        {cartCount > 0 && (
          <View className="absolute right-1 top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-maize-gold px-1">
            <Text className="text-[11px] font-extrabold text-text-carbon">{cartCount}</Text>
          </View>
        )}
      </IconButton>
    </View>
  );
}
