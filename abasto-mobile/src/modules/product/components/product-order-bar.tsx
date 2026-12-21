import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { QuantityStepper } from '../../../components/ui/QuantityStepper';
import { ProductIcon } from './product-chrome';

import { useCartStore } from '@/shared/cart-store';
import { money, unitName, type Presentation } from '@/shared/presentations';

export function ProductOrderBar({ presentation }: { presentation: Presentation }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const add = useCartStore(state => state.add);
  const soldOut = presentation.availability === 'Agotado';
  useEffect(() => { if (!added) return; const timer = setTimeout(() => setAdded(false), 1600); return () => clearTimeout(timer); }, [added]);
  const indicator = `Apartando ${quantity} ${unitName(presentation, quantity)}`;
  return <View className="bg-white px-4 py-3 shadow-lg"><View className="mb-2 flex-row items-center justify-between px-1"><View className="min-w-0 flex-1 flex-row items-center gap-1.5"><View className="h-2 w-2 rounded-full bg-stock-green" /><Text numberOfLines={1} className="text-[12px] text-text-muted">{indicator}</Text></View><Text className="text-[11px] font-bold text-stock-green">+{quantity * presentation.factor} {quantity * presentation.factor === 1 ? 'pieza' : 'piezas'} para tu tienda</Text></View><View className="flex-row items-center gap-3"><QuantityStepper className="h-[52px] flex-row items-center rounded-lg bg-surface-container-low p-1" decreaseClassName={`h-11 w-11 items-center justify-center ${quantity <= 1 ? 'opacity-40' : ''}`} increaseClassName="h-11 w-11 items-center justify-center" valueClassName="min-w-[54px] items-center px-2.5" decreaseLabel={`Disminuir una ${unitName(presentation)}`} increaseLabel={`Aumentar una ${unitName(presentation)}`} decreaseDisabled={quantity <= 1} increaseDisabled={quantity >= 99} onDecrease={() => setQuantity(q => Math.max(1, q - 1))} onIncrease={() => setQuantity(q => Math.min(99, q + 1))} decreaseIcon={<ProductIcon name="minus" />} increaseIcon={<ProductIcon name="plus" />} value={<><Text variant="display" className="text-[18px] font-bold leading-5 text-text-carbon">{quantity}</Text><Text className="text-[10px] font-extrabold uppercase text-text-muted">{unitName(presentation, quantity)}</Text></>} /><Pressable accessibilityLabel="Agregar al pedido" disabled={soldOut || added} onPress={() => { add(presentation.id, quantity); setAdded(true); setTimeout(() => router.push('/carrito'), 600); }} className={`h-[52px] min-w-0 flex-1 flex-row items-center justify-between gap-1 rounded-lg px-4 ${added ? 'bg-stock-green' : 'bg-red-institutional'} ${soldOut ? 'opacity-40' : ''}`}><View className="min-w-0 flex-1 flex-row items-center gap-2"><ProductIcon name={added ? 'success' : 'addCart'} color="white" /><Text className="min-w-0 flex-1 text-center text-[14px] font-bold text-white">{added ? '¡Agregado con Éxito!' : soldOut ? 'Agotado' : 'Agregar al Pedido'}</Text></View><Text variant="display" className="text-[18px] font-extrabold text-white">{money(presentation.priceCents * quantity)}</Text></Pressable></View></View>;
}
