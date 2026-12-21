import { palette } from '@/constants/palette';
import type { StoreCategory } from '@abasto/store-contracts';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { CategoryIcon } from '@/components/category-icon';
import { ProductCard } from '@/components/product-card';
import { StateMessage } from '@/components/ui/StateMessage';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { useBuyAgain } from '../hooks/use-buy-again';
import { Icon, type HomeIcon } from './home-chrome';

export function Heading({ title, icon, action, onAction }: { title: string; icon?: HomeIcon; action?: string; onAction?: () => void }) {
  return <View className="mb-3 flex-row items-center justify-between gap-2 px-4">
    <View className="min-w-0 flex-1 flex-row items-center gap-1.5">{icon && <Icon name={icon} color={palette.primary} size={20} />}<Text variant="display" numberOfLines={1} className="shrink text-[18px] font-bold leading-6 text-text-carbon">{title}</Text></View>
    {action && <Pressable onPress={onAction} hitSlop={10} accessibilityLabel={action} className="shrink-0"><Text className="text-[12px] font-bold text-primary">{action}</Text></Pressable>}
  </View>;
}

export function RepeatPurchases() {
  const { products, isPending, error, refetch } = useBuyAgain();
  return <View className="mt-5"><Heading title="Comprar nuevamente" icon="sync" action="Ver historial" onAction={() => router.push('/pedidos')} />
    {isPending ? <View className="px-4"><StateMessage kind="loading" /></View>
      : error && products.length === 0 ? <View className="px-4"><StateMessage kind="error" message="No se pudieron cargar tus compras anteriores." onRetry={() => void refetch()} /></View>
      : products.length === 0 ? <View className="px-4"><StateMessage kind="empty" message="Cuando apartes tu primer pedido, aquí podrás repetirlo en un toque." /></View>
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {products.map(product => <View key={product.id} className="w-40"><ProductCard product={product} /></View>)}
      </ScrollView>}
  </View>;
}

export function MainCategories({ categories }: { categories: StoreCategory[] }) {
  if (categories.length === 0) return null;
  return <View className="mt-5"><Heading title="Categorías" action="Ver catálogo" onAction={() => router.push('/abarrotes')} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4 }}>
      {categories.map(({ name, icon }) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Ver ${name}`} onPress={() => router.push({ pathname: '/abarrotes', params: { category: name } })} className="w-[72px] items-center gap-1.5 active:opacity-70">
        <View className="h-13 w-13 items-center justify-center rounded-full bg-primary-fixed"><CategoryIcon icon={icon} size={24} /></View>
        <Text numberOfLines={2} className="w-full text-center text-[11px] font-semibold leading-[14px] text-text-carbon">{name}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}
