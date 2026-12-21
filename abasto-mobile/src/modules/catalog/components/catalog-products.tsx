import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { router } from 'expo-router';
import { CatalogIcon } from './catalog-chrome';
import { QuantityStepper } from '../../../components/ui/QuantityStepper';
import { Badge } from '../../../components/ui/Badge';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { ProductImage } from '@/components/ui/ProductImage';
import { StateMessage } from '@/components/ui/StateMessage';
import { useCartStore } from '@/shared/cart-store';
import { defaultPresentation, money, pieceLabel, presentationById, unitName } from '@/shared/presentations';
import { availabilityLabel, packLabel, productAvailability, type Product } from '@/shared/products';

function ProductCard({ product }: { product: Product }) {
  const [presentationId, setPresentationId] = useState(defaultPresentation(product.presentations).id);
  const presentation = presentationById(product.presentations, presentationId);
  const quantity = useCartStore(state => (state.warehouseId ? state.carts[state.warehouseId] : undefined)?.find(line => line.presentationId === presentation.id)?.quantity ?? 0);
  const add = useCartStore(state => state.add);
  const setQuantity = useCartStore(state => state.setQuantity);
  const availability = productAvailability(product);
  const soldOut = presentation.availability === 'Agotado';
  return <View className="w-1/2 px-[5px] pb-2.5"><View className="min-h-[366px] flex-1 justify-between rounded-2xl border border-border-warm bg-white p-2.5">
    <Pressable accessibilityLabel={`Ver detalle de ${product.name}`} onPress={() => router.push({ pathname: '/detalle-producto', params: { productId: product.id } })}><View className="relative mb-2 aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-surface-container-low p-2"><ProductImage uri={product.imageUrl} className="h-full w-full" /><Badge tone={availability === 'Disponible' ? 'stock' : 'neutral'} className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[9px]">{availabilityLabel[availability]}</Badge></View>
      <View className="mb-2 min-h-[54px]"><Text className="text-[10px] font-black uppercase tracking-wider text-primary">{product.category}</Text><Text variant="display" numberOfLines={1} className="mt-0.5 text-[14px] font-bold leading-[18px] text-text-carbon">{product.name}</Text><Text className="mt-0.5 text-[11px] leading-4 text-text-muted">{packLabel(defaultPresentation(product.presentations))}</Text></View>
      <View className="mb-2 rounded-xl border border-border-warm bg-surface-container-low p-2"><View className="flex-row items-end justify-between"><Text variant="display" className="text-[18px] font-black leading-5 text-text-carbon">{money(presentation.priceCents)}</Text><Text className="text-[10px] font-extrabold uppercase text-text-muted">{presentation.name}</Text></View><View className="mt-1 flex-row justify-between border-t border-border-warm/40 pt-1"><Text className="text-[10px] font-bold text-stock-green">{pieceLabel(presentation)}</Text><Text className="text-[10px] text-text-muted">{availabilityLabel[presentation.availability]}</Text></View></View>
    </Pressable>
    <PresentationSelector presentations={product.presentations} selectedId={presentation.id} onSelect={setPresentationId} label={product.name} className="mb-2" />
    {quantity > 0 ? <QuantityStepper className="h-10 flex-row items-center justify-between rounded-xl border border-border-warm bg-surface-container p-1" decreaseClassName="h-8 w-8 items-center justify-center rounded-lg bg-white" increaseClassName="h-8 w-8 items-center justify-center rounded-lg bg-primary" valueClassName="items-center" decreaseLabel={`Disminuir cantidad de ${product.name}`} increaseLabel={`Aumentar cantidad de ${product.name}`} onDecrease={() => setQuantity(presentation.id, quantity - 1)} onIncrease={() => add(presentation.id)} increaseDisabled={soldOut} decreaseIcon={<CatalogIcon name="remove" size={16} />} increaseIcon={<CatalogIcon name="add" color="white" size={16} />} value={<><Text variant="display" className="text-[14px] font-black leading-4 text-text-carbon">{quantity}</Text><Text className="text-[8px] font-black uppercase tracking-wider text-primary">{unitName(presentation, quantity)}</Text></>} /> : <Pressable accessibilityLabel={`Agregar ${product.name}`} disabled={soldOut} onPress={() => add(presentation.id)} className={`h-10 flex-row items-center justify-center gap-1.5 rounded-xl bg-primary ${soldOut ? 'opacity-40' : ''}`}><CatalogIcon name="addCart" color="white" size={18} /><Text className="text-[12px] font-bold text-white">+ Agregar</Text></Pressable>}
  </View></View>;
}

type CatalogProductsProps = { products: Product[]; isPending: boolean; error: unknown; onRetry: () => void; filtered: boolean };

export function CatalogProducts({ products, isPending, error, onRetry, filtered }: CatalogProductsProps) {
  if (isPending) return <View className="px-4 pb-28 pt-3.5"><StateMessage kind="loading" message="Cargando catálogo…" /></View>;
  if (error && products.length === 0) return <View className="px-4 pb-28 pt-3.5"><StateMessage kind="error" message="No se pudo cargar el catálogo." onRetry={onRetry} /></View>;
  if (products.length === 0) return <View className="px-4 pb-28 pt-3.5"><StateMessage kind="empty" message={filtered ? 'No encontramos productos con esa búsqueda.' : 'Este almacén aún no tiene productos en la tienda.'} /></View>;
  return <View className="flex-row flex-wrap px-[11px] pt-3.5 pb-28">{products.map(product => <ProductCard key={product.id} product={product} />)}</View>;
}
