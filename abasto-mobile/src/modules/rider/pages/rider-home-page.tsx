import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { signOut } from '@/modules/auth/hooks/use-session';
import { NoticeSlot } from '../components/notice-slot';
import { RiderHeader } from '../components/rider-header';
import RiderMap from '../components/rider-map';
import { RiderSheet } from '../components/rider-sheet';
import { SaleSheet } from '../components/sale-sheet';
import { SalesList } from '../components/sales-list';
import { StopsList } from '../components/stops-list';
import { UndoBar } from '../components/undo-bar';
import { useMarkSync } from '../hooks/use-mark-sync';
import { useOnline } from '../hooks/use-online';
import { useOutingTracking } from '../hooks/use-outing-tracking';
import { useOverlayPadding } from '../hooks/use-overlay-padding';
import { useRiderRole } from '../hooks/use-rider-role';
import { useRiderToday } from '../hooks/use-rider-today';
import { useSaleSync } from '../hooks/use-sale-sync';
import { connectionLine } from '../lib/connection';
import { buildMapView } from '../lib/map-data';
import { latestUndoable, undoable, undoText, type QueuedMark } from '../lib/mark-queue';
import { urgentNotice, type Notice } from '../lib/notice';
import { isDone, nextItem, progress, type OutingItem } from '../lib/outing';
import { outingIds, startState, startSummary } from '../lib/start';
import { useMarkQueue } from '../services/mark-queue';
import { useSaleQueue } from '../services/sale-queue';
import { useStartStore } from '../services/start-store';

export default function RiderHomePage() {
  const { rider } = useRiderRole(true);
  const { query, outing, pendingCount } = useRiderToday();
  const queue = useMarkQueue(state => state.queue);
  const refusedMarks = useMarkQueue(state => state.rejected);
  useMarkSync();
  useSaleSync();
  const salesQueue = useSaleQueue(state => state.queue);
  const refusedSales = useSaleQueue(state => state.rejected);
  const online = useOnline();
  const startedIds = useStartStore(state => state.ids);
  const remember = useStartStore(state => state.remember);

  const data = query.data;
  const ids = useMemo(() => (data ? outingIds(data) : []), [data]);
  // Null until the outing is known: nothing is asked or stopped on a guess.
  const state = data ? startState(outing.active, ids, startedIds, outing.items.some(isDone)) : null;
  // An outing already under way (something marked) is remembered, so new ids never ask again.
  useEffect(() => {
    if (state === 'started') remember(ids);
  }, [state, ids, remember]);
  const tracking = useOutingTracking(state, ids.join());

  const [salesOpen, setSalesOpen] = useState(false);
  const [selling, setSelling] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const [sheetNonce, setSheetNonce] = useState(0);
  const { padding, onScreenLayout, onHeaderLayout, onSheetLayout } = useOverlayPadding();

  // Selling on the way is for the normal route (model A): an open load with sales.
  const canSell = Boolean(data?.route);
  const current = outing.items.find(item => item.key === selectedKey) ?? nextItem(outing);
  const view = useMemo(() => buildMapView(outing, current?.key ?? null), [outing, current?.key]);
  const pendingKeys = useMemo(() => new Set(queue.map(mark => `${mark.kind}:${mark.targetId}`)), [queue]);
  const { done, total } = progress(outing);
  const unsent = pendingCount + salesQueue.length;
  const notice = urgentNotice(refusedMarks, refusedSales, state === 'started' && tracking.permission === 'denied');
  const held = latestUndoable(queue);

  /** Shows an item (or the next one) and leaves any open form. */
  function select(key: string | null) {
    setSelectedKey(key);
    setSheetNonce(value => value + 1);
  }

  function mark(queued: QueuedMark, item: OutingItem) {
    useMarkQueue.getState().add(undoable(queued, { number: item.number, name: item.title }));
    select(null);
  }

  function undo(queued: QueuedMark) {
    useMarkQueue.getState().undo(queued.markId);
    select(`${queued.kind}:${queued.targetId}`);
  }

  function dismiss(closed: Notice) {
    if (closed.kind === 'mark') useMarkQueue.getState().dismissRejected(closed.id);
    else useSaleQueue.getState().dismissRejected();
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <View className="flex-1" onLayout={onScreenLayout}>
      <RiderMap view={view} position={tracking.position} fitNonce={fitNonce} focusKey={state === 'ask' ? null : current?.key ?? null} padding={padding} onPinPress={select} />

      <View pointerEvents="box-none" style={{ zIndex: 5 }} className="absolute inset-0 justify-between">
        <View pointerEvents="box-none" onLayout={onHeaderLayout} className="gap-2 p-3">
          <RiderHeader done={done} total={total} onList={() => setListOpen(true)} onSell={canSell ? () => setSelling(true) : undefined}
            connection={connectionLine({ offline: !online || query.isRefetchError, unsent, updatedAt: query.dataUpdatedAt })} />
          {notice && <NoticeSlot notice={notice} onDismiss={dismiss} />}
        </View>

        <View pointerEvents="box-none" className="max-h-[75%] shrink">
          <View pointerEvents="box-none" className="gap-2 px-3 pb-2">
            <Pressable accessibilityRole="button" accessibilityLabel="Ver todo el recorrido" onPress={() => setFitNonce(value => value + 1)} className="min-h-[48px] justify-center self-end rounded-full border border-border-warm bg-white px-4 shadow active:opacity-80">
              <Text className="text-[14px] font-bold text-text-carbon">Ver todo</Text>
            </Pressable>
            {held && <UndoBar text={undoText(held)} onUndo={() => undo(held)} />}
          </View>
          <View onLayout={onSheetLayout} className="shrink rounded-t-3xl bg-white shadow-lg">
            <RiderSheet key={sheetNonce} status={data ? 'ready' : query.isError ? 'error' : 'loading'} outing={outing} current={current}
              start={data && state === 'ask' ? startSummary(data, outing) : null} openRoute={canSell} riderName={rider?.riderName ?? ''}
              pendingKeys={pendingKeys} unsent={unsent} onStart={() => remember(ids)} onRefresh={() => void query.refetch()}
              onSell={canSell ? () => setSelling(true) : undefined} onMark={mark} onGoNext={() => select(null)} />
          </View>
        </View>
      </View>

      {selling && <SaleSheet onClose={() => setSelling(false)} onConfirm={sale => { useSaleQueue.getState().add(sale); setSelling(false); setSalesOpen(true); }} />}
      {salesOpen && !selling && <SalesList pending={salesQueue} onSell={() => setSelling(true)} onClose={() => setSalesOpen(false)} />}
      {listOpen && <StopsList items={outing.items} selectedKey={current?.key ?? null} pendingKeys={pendingKeys} riderName={rider?.riderName ?? ''}
        onSelect={item => { select(item.key); setListOpen(false); }} unsent={unsent} activeOuting={outing.active} onClose={() => setListOpen(false)}
        onSignOut={() => { if (!unsent) void signOut().catch(() => {}); }} onOpenSales={canSell ? () => { setListOpen(false); setSalesOpen(true); } : undefined} />}
    </View>
  </SafeAreaView>;
}
