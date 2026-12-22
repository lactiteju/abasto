import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Card } from '@/components/ui/Card';
import { palette } from '@/constants/palette';
import type { useCart } from '@/modules/cart/hooks/use-cart';
import { money, unitName } from '@/shared/presentations';
import { Heading, Icon } from './checkout-ui';

type Cart = ReturnType<typeof useCart>;
/** What is ordered and how much it costs. */
export function OrderSummary({ cart, feeCents }: { cart: Cart; feeCents: number | null }) {
  const subtotal = cart.totalCents === null ? '…' : money(cart.totalCents);
  const total = cart.totalCents === null ? '…' : money(cart.totalCents + (feeCents ?? 0));
  const names = cart.lines.map(line => `${line.product.name} (${line.quantity} ${unitName(line.presentation, line.quantity)})`).join(', ');
  return <><Card><View className="mb-2 flex-row items-center justify-between"><Heading icon="receipt">Resumen de pedido</Heading><Text className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-bold text-text-carbon">{cart.count} {cart.count === 1 ? 'bulto' : 'bultos'}</Text></View><View className="mb-2 flex-row items-center gap-1 rounded-lg bg-surface-container-low p-2"><Icon name="box" color={palette.muted} /><Text numberOfLines={1} className="flex-1 text-[12px] text-text-carbon">{names}</Text><Pressable onPress={() => router.push('/carrito')}><Text className="text-[11px] font-bold text-primary">Ver detalles</Text></Pressable></View><View className="gap-1"><View className="flex-row justify-between"><Text className="text-[14px] text-text-muted">Subtotal productos ({cart.count} {cart.count === 1 ? 'ítem' : 'ítems'})</Text><Text className="font-semibold text-text-carbon">{subtotal}</Text></View><View className="flex-row justify-between"><Text className="text-[14px] text-text-muted">{feeCents === null ? 'Recolección en almacén' : 'Envío a domicilio'}</Text>{feeCents === null ? <Text className="font-extrabold text-stock-green">GRATIS</Text> : <Text className="font-semibold text-text-carbon">{money(feeCents)}</Text>}</View><View className="mt-1 flex-row items-end justify-between pt-2"><View><Text variant="display" className="text-[18px] font-extrabold text-text-carbon">Total a pagar</Text><Text className="text-[11px] text-text-muted">{feeCents === null ? 'Efectivo al recoger' : 'Efectivo contra entrega'}</Text></View><View className="items-end"><Text variant="display" className="text-[22px] font-extrabold text-primary">{total}</Text><Text className="text-[11px] font-bold text-text-carbon">MXN</Text></View></View></View></Card><View className="flex-row items-start gap-1 px-1"><Icon name="shield" color={palette.stockGreen} size={18} /><Text className="flex-1 text-[12px] leading-4 text-text-muted"><Text className="font-bold text-text-carbon">Garantía Abarroteros:</Text> Revisa tu pedido al {feeCents === null ? 'recogerlo' : 'recibirlo'}. Si una pieza viene rota, merma o caduca, se descuenta de inmediato en tu nota antes de pagar.</Text></View></>;
}
