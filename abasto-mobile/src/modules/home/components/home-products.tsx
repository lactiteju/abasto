import { palette } from '@/constants/palette';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { Button } from '../../../components/ui/Button';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { ProductImage } from '@/components/ui/ProductImage';
import { StateMessage } from '@/components/ui/StateMessage';
import { useCatalog } from '@/modules/catalog/hooks/use-catalog';
import { useCartStore } from '@/shared/cart-store';
import { defaultPresentation, money, pieceLabel, presentationById } from '@/shared/presentations';
import { packLabel, type Product } from '@/shared/products';
import { router } from 'expo-router';
import { useBuyAgain } from '../hooks/use-buy-again';
import { categoryIcon } from '../lib/category-icons';
import { Icon } from './home-chrome';

function Heading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View className={`flex-row items-center justify-between gap-2 px-4 ${title === 'Categorías principales' ? 'mb-3' : 'mb-2'}`}><View className="min-w-0 flex-1 flex-row items-center gap-1.5">{title === 'Comprar nuevamente' && <Icon name="sync" color={palette.primary} size={20} />}<Text variant="display" numberOfLines={1} className="shrink text-[18px] font-bold leading-6 text-text-carbon">{title}</Text></View>{action && <Pressable onPress={onAction} accessibilityLabel={action} className="shrink-0 justify-center"><Text className="text-[11px] font-bold text-primary">{action}</Text></Pressable>}</View>;
}

function RepeatCard({ product, onAdd, addedId }: { product: Product; onAdd: (id: string, name: string) => void; addedId: string | null }) {
  const add = useCartStore(state => state.add);
  const [presentationId, setPresentationId] = useState(defaultPresentation(product.presentations).id);
  const presentation = presentationById(product.presentations, presentationId);
  return <View className="w-[204px] justify-between rounded-xl bg-white p-3">
    <View className="my-1 h-28 items-center justify-center"><ProductImage uri={product.imageUrl} className="h-24 w-full" /></View>
    <View><Text className="text-[11px] font-bold uppercase leading-[14px] tracking-wide text-text-muted">{product.category} · {packLabel(defaultPresentation(product.presentations))}</Text><Text numberOfLines={2} className="mt-0.5 min-h-10 text-[14px] font-bold leading-5 text-text-carbon">{product.name}</Text><View className="mt-2"><Text variant="display" className="text-[22px] font-extrabold leading-[26px] text-text-carbon">{money(presentation.priceCents)}</Text><Text className="text-[12px] leading-4 text-text-muted">{pieceLabel(presentation)}</Text></View></View>
    <PresentationSelector presentations={product.presentations} selectedId={presentation.id} onSelect={setPresentationId} label={product.name} className="mt-2" />
    <Button className={`mt-3 gap-1 rounded-lg px-2 py-2 ${presentation.availability === 'Agotado' ? 'opacity-40' : ''}`} disabled={presentation.availability === 'Agotado'} onPress={() => { add(presentation.id); onAdd(product.id, product.name); }} accessibilityLabel={`Agregar ${product.name}`}><Icon name={addedId === product.id ? 'check' : 'add'} color="white" size={18} /><Text className="font-bold text-white">{addedId === product.id ? '¡Listo!' : '+ Agregar'}</Text></Button>
  </View>;
}

export function RepeatPurchases({ onAdd, addedId }: { onAdd: (id: string, name: string) => void; addedId: string | null }) {
  const { products, isPending, error, refetch } = useBuyAgain();
  return <View className="mt-4"><Heading title="Comprar nuevamente" action="Ver todo el historial" onAction={() => router.push('/pedidos')} />
    {isPending ? <View className="px-4"><StateMessage kind="loading" /></View>
      : error && products.length === 0 ? <View className="px-4"><StateMessage kind="error" message="No se pudieron cargar tus compras anteriores." onRetry={() => void refetch()} /></View>
      : products.length === 0 ? <View className="px-4"><StateMessage kind="empty" message="Cuando apartes tu primer pedido, aquí podrás repetirlo en un toque." /></View>
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 2, paddingBottom: 8 }}>
        {products.map(product => <RepeatCard key={product.id} product={product} onAdd={onAdd} addedId={addedId} />)}
      </ScrollView>}
  </View>;
}

export function MainCategories() {
  const { products } = useCatalog();
  const categories = [...new Set(products.map(product => product.category))].slice(0, 8);
  if (categories.length === 0) return null;
  return <View className="mt-4"><Heading title="Categorías principales" action="Ver catálogo" onAction={() => router.push('/abarrotes')} /><View className="flex-row flex-wrap gap-y-2.5 px-[11px]">
    {categories.map(name => <View key={name} className="w-1/4 px-[5px]"><Pressable accessibilityLabel={`Ver ${name}`} onPress={() => router.push({ pathname: '/abarrotes', params: { category: name } })} className="items-center rounded-xl bg-white p-2"><View className="mb-1 h-11 w-11 items-center justify-center rounded-lg bg-surface-container"><Icon name={categoryIcon(name)} color={palette.primary} size={24} /></View><Text numberOfLines={1} className="w-full text-center text-home-xs font-bold text-text-carbon">{name}</Text></Pressable></View>)}
  </View></View>;
}
