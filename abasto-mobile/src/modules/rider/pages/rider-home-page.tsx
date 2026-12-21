import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { signOut } from '@/modules/auth/hooks/use-session';
import { DeliverForm } from '../components/deliver-form';
import { FailForm } from '../components/fail-form';
import RiderMap from '../components/rider-map';
import { SaleSheet } from '../components/sale-sheet';
import { SalesList } from '../components/sales-list';
import { StopCard } from '../components/stop-card';
import { StopsList } from '../components/stops-list';
import { useMarkSync } from '../hooks/use-mark-sync';
import { useSaleSync } from '../hooks/use-sale-sync';
import { useOutingTracking } from '../hooks/use-outing-tracking';
import { useRiderRole } from '../hooks/use-rider-role';
import { useRiderToday } from '../hooks/use-rider-today';
import { deliveredMark, failedMark, visitedMark } from '../lib/mark-queue';
import { buildMapView } from '../lib/map-data';
import { nextItem, progress } from '../lib/outing';
import { useMarkQueue } from '../services/mark-queue';
import { useSaleQueue } from '../services/sale-queue';

type Mode = 'card' | 'deliver' | 'fail';

export default function RiderHomePage() {
  const { rider } = useRiderRole(true);
  const { query, outing, pendingCount } = useRiderToday();
  const queue = useMarkQueue(state => state.queue);
  const rejected = useMarkQueue(state => state.rejected);
  useMarkSync();
  useSaleSync();
  const salesQueue = useSaleQueue(state => state.queue);
  const salesRejected = useSaleQueue(state => state.rejected);
  const [salesOpen, setSalesOpen] = useState(false);
  const [selling, setSelling] = useState(false);
  // Selling on the way is for the normal route (model A): an open load with sales.
  const canSell = Boolean(query.data?.route);
  const tracking = useOutingTracking(outing.active);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('card');
  const [listOpen, setListOpen] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);

  const current = outing.items.find(item => item.key === selectedKey) ?? nextItem(outing);
  const view = useMemo(() => buildMapView(outing, current?.key ?? null), [outing, current?.key]);
  const pendingKeys = useMemo(() => new Set(queue.map(mark => `${mark.kind}:${mark.targetId}`)), [queue]);
  const { done, total } = progress(outing);

  const add = useMarkQueue(state => state.add);
  function afterMark() {
    setSelectedKey(null);
    setMode('card');
  }

  async function leave() {
    if (pendingCount || salesQueue.length) return;
    await signOut();
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <View className="flex-1">
      <RiderMap view={view} position={tracking.position} fitNonce={fitNonce} focusKey={current?.key ?? null}
        onPinPress={pinKey => { setSelectedKey(pinKey); setMode('card'); }} />

      <View pointerEvents="box-none" style={{ zIndex: 5 }} className="absolute left-0 right-0 top-0 flex-row items-center gap-2 p-3">
        <View className="rounded-full bg-white px-4 py-2.5 shadow">
          <Text accessibilityLabel={`Progreso ${done} de ${total}`} variant="display" className="text-[17px] font-extrabold text-text-carbon">{done} de {total}</Text>
        </View>
        {pendingCount > 0 && <View accessibilityLabel="Marcas pendientes de enviar" className="rounded-full bg-maize-gold px-3 py-2.5">
          <Text className="text-[13px] font-bold text-maize-dark">Pendiente de enviar · {pendingCount}</Text>
        </View>}
        <View className="flex-1" />
        {canSell && <Pressable accessibilityRole="button" accessibilityLabel="Vender" onPress={() => setSelling(true)} className="min-h-[48px] justify-center rounded-full bg-stock-green px-4 shadow">
          <Text className="text-[14px] font-bold text-white">Vender</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Ver todo el recorrido" onPress={() => setFitNonce(value => value + 1)} className="min-h-[48px] justify-center rounded-full bg-white px-4 shadow">
          <Text className="text-[14px] font-bold text-text-carbon">Ver todo</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir lista de paradas" onPress={() => setListOpen(true)} className="min-h-[48px] justify-center rounded-full bg-primary px-4 shadow">
          <Text className="text-[14px] font-bold text-white">Lista</Text>
        </Pressable>
      </View>

      {tracking.permission === 'denied' && outing.active && <View className="absolute left-3 right-3 top-[68px] rounded-xl bg-error-container px-4 py-2.5">
        <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">Activa tu ubicación para compartir la ruta con el almacén.</Text>
      </View>}
      {salesRejected.length > 0 && <Pressable onPress={() => useSaleQueue.getState().dismissRejected()} className="absolute left-3 right-3 top-[116px] rounded-xl bg-error-container px-4 py-2.5">
        <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">{salesRejected[0]} (toca para cerrar)</Text>
      </Pressable>}
      {rejected.length > 0 && <Pressable onPress={() => useMarkQueue.getState().dismissRejected()} className="absolute left-3 right-3 top-[68px] rounded-xl bg-error-container px-4 py-2.5">
        <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">{rejected[0]} (toca para cerrar)</Text>
      </Pressable>}

      <View style={{ zIndex: 5 }} className="absolute bottom-0 left-0 right-0 max-h-[75%] rounded-t-3xl bg-white p-4 shadow-lg">
        {query.isPending && !query.data ? <View className="items-center py-6"><ActivityIndicator color="#a8173f" /></View>
          : query.isError && !query.data ? <View className="items-center gap-3 py-4">
            <Text className="text-center text-[15px] text-text-muted">No se pudo cargar tu ruta. Revisa tu conexión.</Text>
            <Pressable accessibilityRole="button" onPress={() => void query.refetch()} className="min-h-[52px] justify-center rounded-xl bg-primary px-6"><Text className="text-[16px] font-bold text-white">Reintentar</Text></Pressable>
          </View>
          : !current ? <View className="items-center gap-3 py-4">
            <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">{outing.items.length ? '¡Ruta terminada!' : 'Sin ruta para hoy'}</Text>
            <Text className="text-center text-[15px] text-text-muted">{outing.items.length ? `Hiciste ${done} de ${total} paradas. Regresa al almacén para liquidar.` : `${rider?.riderName ?? 'Hola'}, el almacén aún no te asigna una salida.`}</Text>
            <Pressable accessibilityRole="button" onPress={() => void query.refetch()} className="min-h-[52px] justify-center rounded-xl border-2 border-border-warm px-6"><Text className="text-[16px] font-bold text-text-carbon">Actualizar</Text></Pressable>
          </View>
          : mode === 'deliver' && current.kind === 'stop' ? <DeliverForm totalCents={current.totalCents ?? 0} cashTenderedCents={current.cashTenderedCents} onCancel={() => setMode('card')}
            onConfirm={cents => { add(deliveredMark(current.id, cents)); afterMark(); }} />
          : mode === 'fail' && current.kind === 'stop' ? <FailForm onCancel={() => setMode('card')} onConfirm={(reason, note) => { add(failedMark(current.id, reason, note)); afterMark(); }} />
          : <StopCard item={current} pendingSync={pendingKeys.has(current.key)} onDeliver={() => setMode('deliver')} onFail={() => setMode('fail')}
            onVisit={() => { add(visitedMark(current.id)); afterMark(); }} />}
      </View>

      {selling && <SaleSheet onClose={() => setSelling(false)} onConfirm={sale => { useSaleQueue.getState().add(sale); setSelling(false); setSalesOpen(true); }} />}
      {salesOpen && !selling && <SalesList pending={salesQueue} onSell={() => setSelling(true)} onClose={() => setSalesOpen(false)} />}
      {listOpen && <StopsList items={outing.items} selectedKey={current?.key ?? null} pendingKeys={pendingKeys} riderName={rider?.riderName ?? ''}
        onSelect={item => { setSelectedKey(item.key); setMode('card'); setListOpen(false); }} signOutBlocked={pendingCount + salesQueue.length > 0} onClose={() => setListOpen(false)} onSignOut={() => void leave()} onOpenSales={canSell ? () => { setListOpen(false); setSalesOpen(true); } : undefined} />}
    </View>
  </SafeAreaView>;
}
