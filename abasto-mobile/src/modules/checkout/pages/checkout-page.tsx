import { palette } from '@/constants/palette';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectableOption } from '@/components/ui/SelectableOption';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { useState } from 'react';
import { CheckoutHeader } from '../components/checkout-header';
import { CheckoutStepper } from '../components/checkout-stepper';
import { Heading, Icon, Radio } from '../components/checkout-ui';
import { FulfillmentCard, type Mode } from '../components/fulfillment-card';
import { OrderSummary } from '../components/order-summary';
import { StateMessage } from '@/components/ui/StateMessage';
import { errorMessage } from '@/lib/api/client';
import { useMe } from '@/modules/account/hooks/use-me';
import { useCart } from '@/modules/cart/hooks/use-cart';
import { useCartCount } from '@/shared/cart-store';
import { money } from '@/shared/presentations';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { useAppConfig } from '@/hooks/use-app-config';
import { useDeliveryForm } from '../hooks/use-delivery-form';
import { PaymentCard } from '../components/payment-card';
import { parseCash } from '../lib/cash';
import { usePlaceOrder } from '../hooks/use-place-order';

type Cart = ReturnType<typeof useCart>;
function Pickup({ cart, delivering }: { cart: Cart; delivering: boolean }) {
  const { warehouses, selectWarehouse } = useWarehouses();
  return <Card><View className="mb-2"><Heading icon="store">{delivering ? 'Almacén que surte' : 'Almacén de recolección'}</Heading></View><View className="gap-1">{warehouses.map(item => { const selected = item.id === cart.warehouse?.id; return <SelectableOption key={item.id} selected={selected} onPress={() => selectWarehouse(item.id)} accessibilityLabel={delivering ? `Pedir a ${item.name}` : `Recoger en ${item.name}`} className={`flex-row items-center gap-2 rounded-lg p-2 ${selected ? 'bg-surface-container-low' : 'bg-surface-container opacity-75'}`}><Radio selected={selected} /><Text className="min-w-0 flex-1 text-[14px] font-bold text-text-carbon">{item.name}</Text>{selected && <Text className="rounded-full bg-maize-gold px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-text-carbon">Elegido</Text>}</SelectableOption>; })}</View></Card>;
}
export default function CheckoutPage() {
  const me = useMe();
  const cart = useCart();
  const cartCount = useCartCount();
  const placeOrder = usePlaceOrder();
  const { features } = useAppConfig();
  const [mode, setMode] = useState<Mode>('pickup');
  const [cash, setCash] = useState('');
  // Delivery exists only while the server says so; the choice falls back to pickup otherwise.
  const delivering = features.delivery && mode === 'delivery';
  const form = useDeliveryForm(cart.warehouse?.id, delivering);
  const feeCents = delivering ? (form.quote?.inRange ? form.quote.feeCents : null) : null;
  const { totalCents } = cart;
  const grandCents = totalCents === null ? null : totalCents + (feeCents ?? 0);
  const total = grandCents === null ? '…' : money(grandCents);
  const empty = !cart.isPending && cart.lines.length === 0;
  const typedCents = parseCash(cash);
  const tenderedCents = typedCents || undefined;
  const deliveryBlock = delivering ? form.request(tenderedCents) : null;
  const cashShort = delivering && tenderedCents !== undefined && grandCents !== null && tenderedCents < grandCents;
  const deliveryNotReady = delivering && (feeCents === null || !deliveryBlock || cashShort);
  const blocked = cart.isPending || empty || cart.hasUnavailable || totalCents === null || !!cart.error || placeOrder.isPending || typedCents === null || !!deliveryNotReady;

  function confirm() {
    if (blocked || !cart.warehouse) return;
    const onSuccess = (order: { id: string }) => router.replace({ pathname: '/pedidos-confirmados', params: { orderId: order.id } });
    if (delivering && deliveryBlock) { placeOrder.mutate({ ...cart.request, fulfillment: 'delivery', delivery: deliveryBlock }, { onSuccess }); return; }
    placeOrder.mutate({ ...cart.request, notes: tenderedCents ? `Paga con $${(tenderedCents / 100).toFixed(2)}` : undefined }, { onSuccess });
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1"><CheckoutHeader customerName={me.data?.customerName ?? ''} cartCount={cartCount} /><ScrollView showsVerticalScrollIndicator={false}><CheckoutStepper delivering={delivering} /><View className="gap-4 px-4 pb-32 pt-4"><Pickup cart={cart} delivering={delivering} /><FulfillmentCard warehouseName={cart.warehouse?.name} canDeliver={features.delivery} mode={delivering ? 'delivery' : 'pickup'} onMode={setMode} form={form} />
    {cart.isPending ? <StateMessage kind="loading" message="Cargando tu pedido…" />
      : cart.error ? <StateMessage kind="error" message="No se pudo cargar tu pedido." onRetry={cart.refetch} />
      : empty ? <StateMessage kind="empty" message="Tu carrito está vacío en este almacén." />
      : <><PaymentCard totalCents={grandCents} cash={cash} onCash={setCash} delivering={delivering} /><OrderSummary cart={cart} feeCents={delivering ? feeCents ?? 0 : null} /></>}
  </View></ScrollView><View className="bg-white px-4 pb-2 pt-3 shadow-lg"><View className="mb-2 flex-row items-center justify-between px-1"><View className="flex-row items-center gap-1"><Icon name="lock" size={16} color={palette.stockGreen} /><Text className="text-[11px] font-semibold text-text-muted">Compra 100% Protegida</Text></View><View className="flex-row items-center gap-1"><Text className="text-[11px] text-text-muted">Total:</Text><Text variant="display" className="text-[18px] font-extrabold text-primary">{total}</Text></View></View>{cart.hasUnavailable && <Text accessibilityRole="alert" className="mb-2 px-1 text-[12px] font-semibold text-error">Hay productos no disponibles en este almacén. Quítalos del carrito para continuar.</Text>}{delivering && !deliveryNotReady ? null : delivering && <Text className="mb-2 px-1 text-[12px] font-semibold text-text-muted">{cashShort ? 'El efectivo con el que pagarás no cubre el total.' : form.hint}</Text>}{typedCents === null && <Text accessibilityRole="alert" className="mb-2 px-1 text-[12px] font-semibold text-error">Revisa el monto con el que pagarás.</Text>}{placeOrder.isError && <Text accessibilityRole="alert" className="mb-2 px-1 text-[12px] font-semibold text-error">{errorMessage(placeOrder.error)}</Text>}<Button className={`gap-2 rounded-xl py-3.5 shadow-lg ${blocked ? 'opacity-50' : ''}`} accessibilityLabel="Confirmar y colocar pedido" disabled={blocked} onPress={confirm}><Icon name="done" color="white" size={22} /><Text variant="display" className="text-[18px] font-bold text-white">{placeOrder.isPending ? 'Enviando…' : delivering ? 'Confirmar pedido a domicilio' : 'Confirmar pedido'}</Text></Button></View></View></SafeAreaView>;
}
