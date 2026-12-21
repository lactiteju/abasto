import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { BrandText as Text } from './ui/brand-text';
import { useMe } from '@/modules/account/hooks/use-me';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { useCartCount } from '@/shared/cart-store';

const wordmark = require('../../assets/images/storefront-wordmark.jpg');
const tileLogo = require('../../assets/images/storefront-tile.jpg');
const icons = {
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  cart: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' },
  person: { ios: 'person', android: 'person', web: 'person' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
} as const satisfies Record<string, React.ComponentProps<typeof SymbolView>['name']>;

export function StorefrontHeader({ section, logoVariant = 'wordmark' }: { section: string; logoVariant?: 'wordmark' | 'tile' }) {
  const tile = logoVariant === 'tile';
  const me = useMe();
  const cartCount = useCartCount();
  const [pickerOpen, setPickerOpen] = useState(false);
  const { warehouses, warehouse, selectWarehouse } = useWarehouses();
  return <View className={`h-16 flex-row items-center justify-between bg-surface px-4 ${tile ? 'border-b border-border-warm' : 'shadow-xs'}`}>
    <View className="min-w-0 flex-1 flex-row items-center gap-2">
      {tile ? <View className="h-9 w-9 items-center justify-center rounded-lg border border-border-warm bg-white p-0.5"><Image source={tileLogo} resizeMode="contain" style={{ width: 30, height: 30 }} /></View> : <Image source={wordmark} resizeMode="contain" style={{ width: 32, height: 32 }} />}
      <View className="min-w-0"><Pressable accessibilityLabel={`Almacén de recolección${warehouse ? `: ${warehouse.name}` : ''}`} onPress={() => setPickerOpen(true)} className="flex-row items-center gap-1"><Text variant={tile ? 'display' : 'body'} numberOfLines={1} className="text-[14px] font-bold text-text-carbon">{me.data?.customerName ?? 'Abarroteros'}</Text><SymbolView name={icons.down} size={16} tintColor={palette.muted} /></Pressable><Text numberOfLines={1} className="text-[11px] font-extrabold uppercase tracking-wider text-primary">{section}</Text></View>
    </View>
    <View className="flex-row items-center">
      <Pressable accessibilityLabel="Notificaciones (vista de demostración)" className="h-11 w-11 items-center justify-center"><SymbolView name={icons.bell} size={22} tintColor={palette.carbon} /><View className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" /></Pressable>
      <Pressable accessibilityLabel={`Carrito de compras, ${cartCount} artículos`} onPress={() => router.push('/carrito')} className="h-11 w-11 items-center justify-center"><SymbolView name={icons.cart} size={22} tintColor={palette.carbon} />{cartCount > 0 && <View className="absolute right-0 top-0 rounded-full bg-maize-gold px-1.5"><Text className="text-[11px] font-extrabold text-text-carbon">{cartCount}</Text></View>}</Pressable>
      <Pressable accessibilityLabel="Cuenta" onPress={() => router.push('/cuenta')} className="ml-1 h-8 w-8 items-center justify-center rounded-full bg-primary"><SymbolView name={icons.person} size={18} tintColor="white" /></Pressable>
    </View>
    <Modal transparent animationType="fade" visible={pickerOpen} onRequestClose={() => setPickerOpen(false)}>
      <Pressable accessibilityLabel="Cerrar selector de almacén" onPress={() => setPickerOpen(false)} className="flex-1 justify-start bg-inverse-surface/60 px-4 pt-20">
        <View className="mx-auto w-full max-w-[400px] gap-1 rounded-xl bg-surface p-3">
          <Text variant="display" className="px-1 pb-1 text-[16px] font-bold text-text-carbon">Recoger en almacén</Text>
          {warehouses.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === warehouse?.id }} accessibilityLabel={item.name} onPress={() => { selectWarehouse(item.id); setPickerOpen(false); }} className={`flex-row items-center justify-between rounded-lg px-3 py-3 ${item.id === warehouse?.id ? 'bg-surface-container-low' : 'bg-white'}`}><Text className="text-[14px] font-bold text-text-carbon">{item.name}</Text>{item.id === warehouse?.id && <Text className="font-bold text-primary">✓</Text>}</Pressable>)}
        </View>
      </Pressable>
    </Modal>
  </View>;
}
