import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useRiderSales } from '../hooks/use-rider-sales';
import { formatMoney } from '../lib/money';
import type { QueuedSale } from '../lib/sale';

type Props = { pending: readonly QueuedSale[]; onSell: () => void; onClose: () => void };

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

/** Today's sales of the rider (synced plus waiting for signal) with the day total. */
export function SalesList({ pending, onSell, onClose }: Props) {
  const sales = useRiderSales(true);
  const synced = sales.data?.sales ?? [];
  const total = (sales.data?.totalCents ?? 0) + pending.reduce((sum, sale) => sum + sale.totalCents, 0);
  return <View accessibilityLabel="Ventas de hoy" style={{ zIndex: 20 }} className="absolute inset-0 bg-surface">
    <View className="flex-row items-center justify-between border-b border-border-warm px-4 py-3">
      <View>
        <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">Ventas de hoy</Text>
        <Text accessibilityLabel="Total vendido hoy" className="text-[14px] font-semibold text-text-muted">{formatMoney(total)} en total</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar ventas" onPress={onClose} className="min-h-[48px] justify-center rounded-xl bg-primary px-5"><Text className="text-[15px] font-bold text-white">Ver mapa</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Nueva venta" onPress={onSell} className="min-h-[56px] items-center justify-center rounded-xl bg-stock-green"><Text variant="display" className="text-[17px] font-extrabold text-white">Nueva venta</Text></Pressable>
      {pending.map(sale => <View key={sale.saleId} className="rounded-xl border-2 border-maize-gold bg-white p-3">
        <View className="flex-row justify-between"><Text className="text-[16px] font-bold text-text-carbon">{sale.customerName}</Text><Text className="text-[16px] font-bold text-text-carbon">{formatMoney(sale.totalCents)}</Text></View>
        <Text className="text-[12px] font-bold text-maize-dark">Pendiente de enviar · {time(sale.request.soldAt ?? new Date().toISOString())}</Text>
      </View>)}
      {synced.map(sale => <View key={sale.id} className="gap-1 rounded-xl border-2 border-border-warm bg-white p-3">
        <View className="flex-row justify-between"><Text className="text-[16px] font-bold text-text-carbon">{sale.customerName}</Text><Text className="text-[16px] font-bold text-text-carbon">{formatMoney(sale.totalCents)}</Text></View>
        <Text className="text-[13px] text-text-muted">{sale.lines.map(line => `${line.quantity} ${line.presentationName} ${line.productName}`).join(' · ')}</Text>
        <Text className="text-[12px] text-text-muted">{time(sale.soldAt)} · recibiste {formatMoney(sale.cashReceivedCents)}{sale.changeCents > 0 ? ` · cambio ${formatMoney(sale.changeCents)}` : ''}</Text>
      </View>)}
      {!pending.length && !synced.length && <Text className="py-8 text-center text-[15px] text-text-muted">Aún no hay ventas hoy.</Text>}
    </ScrollView>
  </View>;
}
