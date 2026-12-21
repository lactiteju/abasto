import { palette } from '@/constants/palette';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { SelectableOption } from '@/components/ui/SelectableOption';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { useState } from 'react';
import { StateMessage } from '@/components/ui/StateMessage';
import { errorMessage } from '@/lib/api/client';
import { useMe } from '@/modules/account/hooks/use-me';
import { useCart } from '@/modules/cart/hooks/use-cart';
import { useCartCount } from '@/shared/cart-store';
import { money, unitName } from '@/shared/presentations';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { useAppConfig } from '@/hooks/use-app-config';
import { useDeliveryForm, type DeliveryForm } from '../hooks/use-delivery-form';
import { deliveryDayPhrase, formatCutoff } from '@/shared/order-labels';
import { usePlaceOrder } from '../hooks/use-place-order';

type IconName = React.ComponentProps<typeof SymbolView>['name'];
const icons = {
  back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }, bell: { ios: 'bell', android: 'notifications', web: 'notifications' }, cart: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' },
  store: { ios: 'storefront', android: 'store', web: 'store' }, pin: { ios: 'mappin', android: 'location_on', web: 'location_on' }, truck: { ios: 'shippingbox', android: 'local_shipping', web: 'local_shipping' }, clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  box: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }, consolidated: { ios: 'shippingbox', android: 'all_inbox', web: 'all_inbox' }, money: { ios: 'banknote', android: 'payments', web: 'payments' }, receipt: { ios: 'receipt', android: 'receipt_long', web: 'receipt_long' },
  check: { ios: 'checkmark', android: 'check', web: 'check' }, shield: { ios: 'checkmark.shield', android: 'verified_user', web: 'verified_user' }, rise: { ios: 'arrow.up.right', android: 'trending_up', web: 'trending_up' },
  info: { ios: 'info.circle', android: 'info', web: 'info' }, bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance' }, terminal: { ios: 'creditcard', android: 'point_of_sale', web: 'point_of_sale' }, lock: { ios: 'lock', android: 'lock', web: 'lock' }, done: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
} as const satisfies Record<string, IconName>;
function Icon({ name, color = palette.primary, size = 20 }: { name: keyof typeof icons; color?: string; size?: number }) { return <SymbolView name={icons[name]} size={size} tintColor={color} />; }
function Heading({ icon, children }: { icon: keyof typeof icons; children: string }) { return <SectionHeading title={children} leading={<Icon name={icon} />} variant="display" className="gap-1" />; }
function Radio({ selected }: { selected: boolean }) { return <View className={`h-5 w-5 items-center justify-center rounded-full ${selected ? 'bg-primary' : 'bg-surface-container-highest'}`}><View className={`h-2 w-2 rounded-full ${selected ? 'bg-white' : 'bg-surface'}`} /></View>; }
function Stepper() { return <View className="bg-surface-container-low px-4 py-2 shadow-xs"><View className="relative flex-row justify-between"><View className="absolute left-4 right-4 top-[13px] h-[2px] bg-border-warm" />{['Almacén', 'Recolección', 'Pago', 'Final'].map((step, i) => <View key={step} className="items-center gap-1"><View className={`h-7 w-7 items-center justify-center rounded-full ${i < 2 ? 'bg-stock-green' : i === 2 ? 'bg-primary' : 'bg-surface-container-high'}`}>{i < 2 ? <Icon name="check" size={16} color="white" /> : <Text className={i === 2 ? 'font-bold text-white' : 'text-text-muted'}>{i + 1}</Text>}</View><Text className={`text-[11px] font-semibold ${i === 2 ? 'text-primary' : i === 3 ? 'text-text-muted' : 'text-text-carbon'}`}>{step}</Text></View>)}</View></View>; }

type Cart = ReturnType<typeof useCart>;
function Pickup({ cart }: { cart: Cart }) {
  const { warehouses, selectWarehouse } = useWarehouses();
  return <Card><View className="mb-2"><Heading icon="store">Almacén de recolección</Heading></View><View className="gap-1">{warehouses.map(item => { const selected = item.id === cart.warehouse?.id; return <SelectableOption key={item.id} selected={selected} onPress={() => selectWarehouse(item.id)} accessibilityLabel={`Recoger en ${item.name}`} className={`flex-row items-center gap-2 rounded-lg p-2 ${selected ? 'bg-surface-container-low' : 'bg-surface-container opacity-75'}`}><Radio selected={selected} /><Text className="min-w-0 flex-1 text-[14px] font-bold text-text-carbon">{item.name}</Text>{selected && <Text className="rounded-full bg-maize-gold px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-text-carbon">Elegido</Text>}</SelectableOption>; })}</View></Card>;
}
type Mode = 'pickup' | 'delivery';
function ModeChoice({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return <View className="mb-2 flex-row gap-2">{([['pickup', 'Recoger', 'store'], ['delivery', 'Reparto', 'truck']] as const).map(([value, label, icon]) => { const selected = mode === value; return <SelectableOption key={value} selected={selected} onPress={() => onMode(value)} accessibilityLabel={value === 'pickup' ? 'Recoger en el almacén' : 'Reparto a domicilio'} className={`flex-1 flex-row items-center gap-2 rounded-lg p-2 ${selected ? 'bg-surface-container-low' : 'bg-surface-container opacity-75'}`}><Radio selected={selected} /><Icon name={icon} size={18} /><Text className="text-[14px] font-bold text-text-carbon">{label}</Text></SelectableOption>; })}</View>;
}
function Fulfillment({ cart, canDeliver, mode, onMode, form }: { cart: Cart; canDeliver: boolean; mode: Mode; onMode: (mode: Mode) => void; form: DeliveryForm }) {
  const input = 'flex-1 py-1.5 text-[13px] text-text-carbon';
  const { quote } = form;
  return <Card>
    {canDeliver && <ModeChoice mode={mode} onMode={onMode} />}
    {mode === 'pickup' ? <>
      <View className="mb-2"><Heading icon="clock">Recolección</Heading></View>
      <View className="flex-row items-start gap-1 rounded-lg bg-stock-green-bg p-2">
        <Icon name="consolidated" color={palette.stockGreen} />
        <View className="min-w-0 flex-1">
          <Text className="text-[14px] font-bold text-stock-green">Apartado sin costo</Text>
          <Text className="text-[14px] leading-[18px] text-text-carbon">Tu pedido queda apartado en {cart.warehouse?.name ?? 'el almacén'}. Pasa por él y págalo en efectivo antes de que venza el apartado.</Text>
        </View>
      </View>
    </> : <>
      <View className="mb-2"><Heading icon="pin">Dirección de entrega</Heading></View>
      <View className="gap-2">
        <Field className="px-2"><TextInput accessibilityLabel="Dirección de entrega" placeholder="Calle, número y colonia" value={form.address} onChangeText={form.setAddress} maxLength={300} className={input} /></Field>
        <Field className="px-2"><TextInput accessibilityLabel="Referencias" placeholder="Referencias (opcional)" value={form.references} onChangeText={form.setReferences} maxLength={300} className={input} /></Field>
        <Field className="px-2"><TextInput accessibilityLabel="Teléfono de contacto" placeholder="Teléfono / WhatsApp" keyboardType="phone-pad" value={form.phone} onChangeText={form.setPhone} maxLength={20} className={input} /></Field>
        <Button className={`gap-2 rounded-lg py-2.5 ${form.locating ? 'opacity-50' : ''}`} accessibilityLabel="Usar mi ubicación actual" disabled={form.locating} onPress={() => void form.locate()}><Icon name="pin" color="white" size={18} /><Text className="font-bold text-white">{form.locating ? 'Obteniendo ubicación…' : form.point ? 'Actualizar mi ubicación' : 'Usar mi ubicación actual'}</Text></Button>
        {form.problem && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{form.problem}</Text>}
        {quote && (quote.inRange
          ? <View className="flex-row items-start gap-1 rounded-lg bg-stock-green-bg p-2"><Icon name="truck" color={palette.stockGreen} /><View className="min-w-0 flex-1"><Text className="text-[14px] font-bold text-stock-green">Envío {money(quote.feeCents ?? 0)}</Text><Text className="text-[12px] text-text-carbon">Estás a {quote.distanceKm} km del almacén. Pagas en efectivo al repartidor.</Text><Text className="mt-1 text-[14px] font-bold text-text-carbon">Te llega {deliveryDayPhrase(quote.deliveryDate)}</Text><Text className="text-[12px] text-text-muted">Pide antes de las {formatCutoff(quote.cutoff)} para recibir mañana.</Text></View></View>
          : <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">Estás a {quote.distanceKm} km y el reparto llega hasta {quote.maxKm} km. Elige recoger en el almacén.</Text>)}
      </View>
    </>}
  </Card>;
}
function Payment({ totalCents, cash, onCash, delivering }: { totalCents: number | null; cash: string; onCash: (value: string) => void; delivering: boolean }) {
  const change = totalCents === null ? 0 : Number(cash) - totalCents / 100;
  const methods: [string, string, keyof typeof icons][] = [[delivering ? 'Efectivo contra entrega' : 'Efectivo al recoger', delivering ? 'Paga en efectivo al repartidor cuando recibas tu pedido.' : 'Paga en el almacén cuando recojas tu pedido.', 'money']];
  return <Card><View className="mb-2 flex-row items-center justify-between"><Heading icon="money">Forma de liquidación</Heading><Text className="text-[11px] text-text-muted">{delivering ? 'Al recibir' : 'Al recoger'}</Text></View><View className="gap-2">{methods.map(([title, description, icon]) => <View key={title} className="rounded-xl bg-surface-container-low p-2"><View className="flex-row items-start gap-2"><View className="mt-0.5"><Radio selected /></View><View className="flex-1"><View className="flex-row items-center justify-between gap-1"><Text className="flex-1 text-[14px] font-bold text-text-carbon">{title}</Text><Icon name={icon} color={palette.stockGreen} /></View><Text className="mt-0.5 text-[12px] leading-4 text-text-muted">{description}</Text></View></View><View className="mt-2 rounded-lg bg-white p-2 shadow-xs"><View className="mb-2 flex-row items-center gap-1"><Icon name="info" size={18} color={palette.maizeDark} /><Text className="text-[11px] font-bold text-maize-dark">Ten preparado el importe o indica tu billete</Text></View><View className="flex-row items-center justify-between gap-2"><Text className="text-[11px] font-bold text-text-carbon">¿Con cuánto pagarás?</Text><Field className="w-36 px-2"><Text className="text-text-muted">$</Text><TextInput accessibilityLabel="Monto en efectivo" keyboardType="numeric" value={cash} onChangeText={onCash} className="flex-1 py-1.5 text-right text-[12px] font-bold text-text-carbon" /></Field></View><View className="mt-1 flex-row items-center justify-between gap-1 pt-1"><Text className="text-[12px] text-text-muted">Cambio que te darán:</Text><Text className={`text-[18px] font-extrabold ${change < 0 ? 'text-error' : 'text-stock-green'}`}>{change < 0 ? 'Monto insuficiente' : `$${change.toFixed(2)} MXN`}</Text></View></View></View>)}</View></Card>;
}
function Summary({ cart, feeCents }: { cart: Cart; feeCents: number | null }) {
  const subtotal = cart.totalCents === null ? '…' : money(cart.totalCents);
  const total = cart.totalCents === null ? '…' : money(cart.totalCents + (feeCents ?? 0));
  const names = cart.lines.map(line => `${line.product.name} (${line.quantity} ${unitName(line.presentation, line.quantity)})`).join(', ');
  return <><Card><View className="mb-2 flex-row items-center justify-between"><Heading icon="receipt">Resumen de pedido</Heading><Text className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-bold text-text-carbon">{cart.count} {cart.count === 1 ? 'bulto' : 'bultos'}</Text></View><View className="mb-2 flex-row items-center gap-1 rounded-lg bg-surface-container-low p-2"><Icon name="box" color={palette.muted} /><Text numberOfLines={1} className="flex-1 text-[12px] text-text-carbon">{names}</Text><Pressable onPress={() => router.push('/carrito')}><Text className="text-[11px] font-bold text-primary">Ver detalles</Text></Pressable></View><View className="gap-1"><View className="flex-row justify-between"><Text className="text-[14px] text-text-muted">Subtotal productos ({cart.count} {cart.count === 1 ? 'ítem' : 'ítems'})</Text><Text className="font-semibold text-text-carbon">{subtotal}</Text></View><View className="flex-row justify-between"><Text className="text-[14px] text-text-muted">{feeCents === null ? 'Recolección en almacén' : 'Envío a domicilio'}</Text>{feeCents === null ? <Text className="font-extrabold text-stock-green">GRATIS</Text> : <Text className="font-semibold text-text-carbon">{money(feeCents)}</Text>}</View><View className="mt-1 flex-row items-end justify-between pt-2"><View><Text variant="display" className="text-[18px] font-extrabold text-text-carbon">Total a liquidar</Text><Text className="text-[11px] text-text-muted">{feeCents === null ? 'Efectivo al recoger' : 'Efectivo contra entrega'}</Text></View><View className="items-end"><Text variant="display" className="text-[22px] font-extrabold text-primary">{total}</Text><Text className="text-[11px] font-bold text-text-carbon">MXN</Text></View></View></View></Card><View className="flex-row items-start gap-1 px-1"><Icon name="shield" color={palette.stockGreen} size={18} /><Text className="flex-1 text-[12px] leading-4 text-text-muted"><Text className="font-bold text-text-carbon">Garantía Abarroteros:</Text> Revisa tu pedido al recogerlo. Si una pieza viene rota, merma o caduca, se descuenta de inmediato en tu nota antes de pagar.</Text></View></>;
}
export default function CheckoutPage() {
  const me = useMe();
  const cart = useCart();
  const cartCount = useCartCount();
  const placeOrder = usePlaceOrder();
  const { features } = useAppConfig();
  const [mode, setMode] = useState<Mode>('pickup');
  const [cash, setCash] = useState('');
  const form = useDeliveryForm(cart.warehouse?.id);
  // Delivery exists only while the server says so; the choice falls back to pickup otherwise.
  const delivering = features.delivery && mode === 'delivery';
  const feeCents = delivering ? (form.quote?.inRange ? form.quote.feeCents : null) : null;
  const { totalCents } = cart;
  const grandCents = totalCents === null ? null : totalCents + (feeCents ?? 0);
  const total = grandCents === null ? '…' : money(grandCents);
  const empty = !cart.isPending && cart.lines.length === 0;
  const amount = Number(cash);
  const tenderedCents = amount > 0 ? Math.round(amount * 100) : undefined;
  const deliveryBlock = delivering ? form.request(tenderedCents) : null;
  const cashShort = delivering && tenderedCents !== undefined && grandCents !== null && tenderedCents < grandCents;
  const deliveryNotReady = delivering && (feeCents === null || !deliveryBlock || cashShort);
  const blocked = cart.isPending || empty || cart.hasUnavailable || totalCents === null || !!cart.error || placeOrder.isPending || !!deliveryNotReady;

  function confirm() {
    if (blocked || !cart.warehouse) return;
    const onSuccess = (order: { id: string }) => router.replace({ pathname: '/pedidos-confirmados', params: { orderId: order.id } });
    if (delivering && deliveryBlock) { placeOrder.mutate({ ...cart.request, fulfillment: 'delivery', delivery: deliveryBlock }, { onSuccess }); return; }
    placeOrder.mutate({ ...cart.request, notes: amount > 0 ? `Paga con $${amount.toFixed(2)}` : undefined }, { onSuccess });
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><View className="h-16 flex-row items-center justify-between gap-2 bg-surface px-3 shadow-xs"><View className="min-w-0 flex-1 flex-row items-center gap-1"><IconButton accessibilityLabel="Volver al carrito" onPress={() => router.push('/carrito')}><Icon name="back" color={palette.carbon} size={24} /></IconButton><View className="min-w-0 flex-1"><Text variant="display" numberOfLines={1} className="text-[18px] font-semibold text-text-carbon">Checkout — Confirmación Y Apartado</Text><Text numberOfLines={1} className="text-[11px] font-bold text-text-muted">{me.data?.customerName ?? ''}</Text></View></View><View className="flex-row gap-1"><View className="h-11 w-11 items-center justify-center"><Icon name="bell" color={palette.carbon} size={22} /><View className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" /></View><IconButton accessibilityLabel={`Carrito de compras, ${cartCount} artículos`} onPress={() => router.push('/carrito')}><Icon name="cart" color={palette.carbon} size={22} />{cartCount > 0 && <View className="absolute right-1 top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-maize-gold px-1"><Text className="text-[11px] font-extrabold text-text-carbon">{cartCount}</Text></View>}</IconButton></View></View><ScrollView showsVerticalScrollIndicator={false}><Stepper /><View className="gap-4 px-4 pb-32 pt-4"><Pickup cart={cart} /><Fulfillment cart={cart} canDeliver={features.delivery} mode={delivering ? 'delivery' : 'pickup'} onMode={setMode} form={form} />
    {cart.isPending ? <StateMessage kind="loading" message="Cargando tu pedido…" />
      : cart.error ? <StateMessage kind="error" message="No se pudo cargar tu pedido." onRetry={cart.refetch} />
      : empty ? <StateMessage kind="empty" message="Tu carrito está vacío en este almacén." />
      : <><Payment totalCents={grandCents} cash={cash} onCash={setCash} delivering={delivering} /><Summary cart={cart} feeCents={delivering ? feeCents ?? 0 : null} /></>}
  </View></ScrollView><View className="bg-white px-4 pb-2 pt-3 shadow-lg"><View className="mb-2 flex-row items-center justify-between px-1"><View className="flex-row items-center gap-1"><Icon name="lock" size={16} color={palette.stockGreen} /><Text className="text-[11px] font-semibold text-text-muted">Compra 100% Protegida</Text></View><View className="flex-row items-center gap-1"><Text className="text-[11px] text-text-muted">Total:</Text><Text variant="display" className="text-[18px] font-extrabold text-primary">{total}</Text></View></View>{cart.hasUnavailable && <Text accessibilityRole="alert" className="mb-2 px-1 text-[12px] font-semibold text-error">Hay productos no disponibles en este almacén. Quítalos del carrito para continuar.</Text>}{delivering && !deliveryNotReady ? null : delivering && <Text className="mb-2 px-1 text-[12px] font-semibold text-text-muted">{cashShort ? 'El efectivo con el que pagarás no cubre el total.' : 'Escribe tu dirección y teléfono y usa tu ubicación para calcular el envío.'}</Text>}{placeOrder.isError && <Text accessibilityRole="alert" className="mb-2 px-1 text-[12px] font-semibold text-error">{errorMessage(placeOrder.error)}</Text>}<Button className={`gap-2 rounded-xl py-3.5 shadow-lg ${blocked ? 'opacity-50' : ''}`} accessibilityLabel="Confirmar y colocar pedido" disabled={blocked} onPress={confirm}><Icon name="done" color="white" size={22} /><Text variant="display" className="text-[18px] font-bold text-white">{placeOrder.isPending ? 'Apartando…' : delivering ? 'Confirmar Pedido a Domicilio' : 'Confirmar y Apartar Pedido'}</Text></Button></View></View></SafeAreaView>;
}
