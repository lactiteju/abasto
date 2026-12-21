import type { RiderCustomer } from '@abasto/store-contracts';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { palette } from '@/constants/palette';
import { useRiderCustomers, useRiderLoad } from '../hooks/use-rider-sales';
import { changeDue, centsToInput, formatMoney, parseMoneyToCents } from '../lib/money';
import { buildSale, maxQuantity, priceCart, type Cart, type QueuedSale } from '../lib/sale';

type Step = 'customer' | 'products' | 'pay';
type Props = { onClose: () => void; onConfirm: (sale: QueuedSale) => void };

const PUBLIC: RiderCustomer = { id: '', name: 'Público general', phone: '', rules: [] };

/** «Vender»: customer → products from the load → cash and change → confirm (queued like the marks). */
export function SaleSheet({ onClose, onConfirm }: Props) {
  const [step, setStep] = useState<Step>('customer');
  const [customer, setCustomer] = useState<RiderCustomer>(PUBLIC);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Cart>({});
  const [cashText, setCashText] = useState('');
  const { query: loadQuery, items } = useRiderLoad(true);
  const customers = useRiderCustomers(search, step === 'customer');

  const priced = useMemo(() => priceCart(items, cart, customer.rules), [items, cart, customer]);
  const cash = parseMoneyToCents(cashText);
  const change = cash === null ? null : cash - priced.totalCents;
  const canConfirm = cash !== null && cash >= priced.totalCents && priced.totalCents > 0;

  function setQuantity(id: string, value: number) {
    setCart(current => ({ ...current, [id]: value }));
  }

  const header = (title: string, back: () => void) => <View className="flex-row items-center justify-between border-b border-border-warm px-4 py-3">
    <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={back} className="min-h-[48px] justify-center rounded-xl border-2 border-border-warm bg-white px-4"><Text className="text-[15px] font-bold text-text-carbon">{step === 'customer' ? 'Cerrar' : 'Atrás'}</Text></Pressable>
  </View>;

  if (step === 'customer') return <View accessibilityLabel="Vender: cliente" style={{ zIndex: 20 }} className="absolute inset-0 bg-surface">
    {header('Vender · ¿A quién?', onClose)}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Público general" onPress={() => { setCustomer(PUBLIC); setStep('products'); }} className="min-h-[60px] justify-center rounded-xl bg-primary px-4">
        <Text variant="display" className="text-[17px] font-extrabold text-white">Público general</Text>
        <Text className="text-[13px] text-white/80">Sin cliente registrado · precio de lista</Text>
      </Pressable>
      <TextInput accessibilityLabel="Buscar cliente" value={search} onChangeText={setSearch} placeholder="Buscar cliente del almacén" placeholderTextColor={palette.muted}
        className="min-h-[52px] rounded-xl border-2 border-border-warm bg-white px-4 text-[16px] text-text-carbon" />
      {customers.isPending && !customers.data ? <ActivityIndicator color="#a8173f" />
        : customers.isError && !customers.data ? <Text accessibilityRole="alert" className="text-[14px] text-error">No se pudo cargar la lista de clientes. Puedes vender a Público general.</Text>
        : (customers.data ?? []).map(entry => <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`Cliente ${entry.name}`} onPress={() => { setCustomer(entry); setStep('products'); }}
          className="min-h-[60px] justify-center rounded-xl border-2 border-border-warm bg-white px-4">
          <Text className="text-[16px] font-bold text-text-carbon">{entry.name}</Text>
          {entry.phone ? <Text className="text-[13px] text-text-muted">{entry.phone}</Text> : null}
        </Pressable>)}
      {customers.data?.length === 0 && <Text className="py-4 text-center text-[14px] text-text-muted">Sin resultados.</Text>}
    </ScrollView>
  </View>;

  if (step === 'products') return <View accessibilityLabel="Vender: productos" style={{ zIndex: 20 }} className="absolute inset-0 bg-surface">
    {header(`Vender · ${customer.name}`, () => setStep('customer'))}
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }}>
      {loadQuery.isPending && !loadQuery.data && <ActivityIndicator color="#a8173f" />}
      {loadQuery.isError && !loadQuery.data && <Text accessibilityRole="alert" className="text-[14px] text-error">No se pudo cargar tu carga. Revisa tu conexión.</Text>}
      {items.map(item => <View key={item.productId} className="gap-2 rounded-xl border-2 border-border-warm bg-white p-3">
        <View className="flex-row items-center gap-3">
          <ProductImage uri={item.imageUrl} className="h-16 w-16 rounded-lg" />
          <View className="flex-1">
            <Text numberOfLines={2} className="text-[16px] font-bold text-text-carbon">{item.name}</Text>
            <Text className={`text-[13px] font-semibold ${item.remainingQuantity === 0 ? 'text-error' : 'text-text-muted'}`}>{item.remainingQuantity === 0 ? 'Agotado en tu carga' : `Te quedan ${item.remainingQuantity} pzas`}</Text>
          </View>
        </View>
        {item.presentations.map(p => {
          const quantity = cart[p.id] ?? 0;
          const max = maxQuantity(item, p, cart);
          const unit = priced.lines.find(line => line.presentationId === p.id)?.unitCents ?? p.priceCents;
          return <View key={p.id} className="flex-row items-center justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2">
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-text-carbon">{p.name}</Text>
              <Text className="text-[13px] text-text-muted">{formatMoney(unit)}{unit !== p.priceCents ? ` (lista ${formatMoney(p.priceCents)})` : ''}</Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${p.name} de ${item.name}`} disabled={quantity === 0} onPress={() => setQuantity(p.id, quantity - 1)} className={`h-12 w-12 items-center justify-center rounded-full border-2 border-border-warm bg-white ${quantity === 0 ? 'opacity-40' : ''}`}><Text className="text-[22px] font-bold text-text-carbon">−</Text></Pressable>
              <Text accessibilityLabel={`Cantidad ${p.name} de ${item.name}`} className="w-8 text-center text-[18px] font-extrabold text-text-carbon">{quantity}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Agregar ${p.name} de ${item.name}`} disabled={max < 1} onPress={() => setQuantity(p.id, quantity + 1)} className={`h-12 w-12 items-center justify-center rounded-full bg-primary ${max < 1 ? 'opacity-40' : ''}`}><Text className="text-[22px] font-bold text-white">+</Text></Pressable>
            </View>
          </View>;
        })}
      </View>)}
      {loadQuery.data && !items.length && <Text className="py-6 text-center text-[15px] text-text-muted">Tu carga no tiene productos.</Text>}
    </ScrollView>
    <View className="absolute bottom-0 left-0 right-0 flex-row items-center gap-3 border-t border-border-warm bg-white p-4">
      <View className="flex-1"><Text className="text-[12px] font-bold uppercase text-text-muted">Total</Text><Text accessibilityLabel="Total de la venta" variant="display" className="text-[24px] font-extrabold text-text-carbon">{formatMoney(priced.totalCents)}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Continuar al cobro" disabled={priced.totalCents === 0} onPress={() => { setCashText(centsToInput(priced.totalCents)); setStep('pay'); }} className={`min-h-[56px] justify-center rounded-xl bg-primary px-6 ${priced.totalCents === 0 ? 'opacity-50' : ''}`}><Text variant="display" className="text-[17px] font-extrabold text-white">Cobrar</Text></Pressable>
    </View>
  </View>;

  return <View accessibilityLabel="Vender: cobro" style={{ zIndex: 20 }} className="absolute inset-0 bg-surface">
    {header('Cobro', () => setStep('products'))}
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View className="gap-1 rounded-xl border-2 border-border-warm bg-white p-4">
        <Text className="text-[13px] font-bold uppercase text-text-muted">{customer.name}</Text>
        {priced.lines.map(line => <View key={line.presentationId} className="flex-row justify-between gap-2">
          <Text className="flex-1 text-[15px] text-text-carbon">{line.quantity} × {line.presentationName} {line.productName}</Text>
          <Text className="text-[15px] font-semibold text-text-carbon">{formatMoney(line.lineCents)}</Text>
        </View>)}
      </View>
      <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
        <Text className="text-[15px] font-semibold text-text-muted">Total</Text>
        <Text variant="display" className="text-[22px] font-extrabold text-text-carbon">{formatMoney(priced.totalCents)}</Text>
      </View>
      <View className="gap-1">
        <Text className="text-[12px] font-bold uppercase tracking-wider text-text-muted">Efectivo recibido</Text>
        <View className="flex-row items-center rounded-xl border-2 border-primary bg-white px-4">
          <Text className="text-[22px] font-bold text-text-carbon">$</Text>
          <TextInput accessibilityLabel="Efectivo recibido" keyboardType="decimal-pad" value={cashText} onChangeText={setCashText} selectTextOnFocus placeholderTextColor={palette.muted} className="min-w-0 flex-1 py-3 pl-2 text-[26px] font-bold text-text-carbon outline-none" />
        </View>
      </View>
      {cash === null ? <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">Escribe un monto válido.</Text>
        : change !== null && change < 0 ? <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">Falta {formatMoney(-change)} para cubrir el total.</Text>
        : <View accessibilityLabel="Cambio" className="rounded-xl bg-stock-green-bg px-4 py-3"><Text variant="display" className="text-[22px] font-extrabold text-stock-green">{changeDue(cash, priced.totalCents) === null ? 'Sin cambio' : `Cambio: ${formatMoney(change ?? 0)}`}</Text></View>}
      <Pressable accessibilityRole="button" accessibilityLabel="Confirmar venta" disabled={!canConfirm} onPress={() => cash !== null && onConfirm(buildSale(items, cart, customer.rules, { customerId: customer.id || null, customerName: customer.name, cashReceivedCents: cash }))}
        className={`min-h-[60px] items-center justify-center rounded-xl bg-stock-green ${canConfirm ? '' : 'opacity-50'}`}><Text variant="display" className="text-[18px] font-extrabold text-white">Confirmar venta</Text></Pressable>
    </ScrollView>
  </View>;
}
