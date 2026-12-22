import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { deliveredMark, failedMark, visitedMark, type QueuedMark } from '../lib/mark-queue';
import { nextItem, type Outing, type OutingItem } from '../lib/outing';
import type { startSummary } from '../lib/start';
import { endSummary } from '../lib/summary';
import { ActionButton } from './action-button';
import { DeliverForm } from './deliver-form';
import { EndSheet } from './end-sheet';
import { FailForm } from './fail-form';
import { IdleSheet } from './idle-sheet';
import { SheetBody } from './sheet-body';
import { StartSheet } from './start-sheet';
import { StopCard } from './stop-card';

type Props = {
  status: 'loading' | 'error' | 'ready';
  outing: Outing;
  /** The selected item, else the next pending one. */
  current: OutingItem | null;
  /** Set while the route waits for "Empezar ruta". */
  start: ReturnType<typeof startSummary> | null;
  openRoute: boolean;
  riderName: string;
  pendingKeys: ReadonlySet<string>;
  unsent: number;
  onStart: () => void;
  onRefresh: () => void;
  onSell?: () => void;
  onMark: (mark: QueuedMark, item: OutingItem) => void;
  onGoNext: () => void;
};

/** Picks what the bottom sheet shows. Remount it (by key) to leave a form. */
export function RiderSheet({ status, outing, current, start, openRoute, riderName, pendingKeys, unsent, onStart, onRefresh, onSell, onMark, onGoNext }: Props) {
  const [mode, setMode] = useState<'card' | 'deliver' | 'fail'>('card');

  if (status === 'loading') return <SheetBody><View className="items-center py-6"><ActivityIndicator color="#a8173f" /></View></SheetBody>;
  if (status === 'error') return <SheetBody><View className="gap-3 py-2">
    <Text className="text-center text-[15px] text-text-muted">No se pudo cargar tu ruta. Revisa tu conexión.</Text>
    <ActionButton label="Reintentar" tone="red" onPress={onRefresh} />
  </View></SheetBody>;
  if (start) return <SheetBody><StartSheet summary={start} onStart={onStart} /></SheetBody>;

  if (!current) {
    if (outing.items.length) return <SheetBody><EndSheet summary={endSummary(outing.items)} unsent={unsent} onRefresh={onRefresh} /></SheetBody>;
    return <SheetBody>{openRoute
      ? <IdleSheet title="Salida abierta, sin paradas" message="Puedes vender lo que llevas en tu carga." onSell={onSell} onRefresh={onRefresh} />
      : <IdleSheet title="Sin ruta para hoy" message={`${riderName || 'Hola'}, el almacén aún no te asigna una salida.`} onRefresh={onRefresh} />}</SheetBody>;
  }

  if (mode === 'deliver' && current.kind === 'stop') return <SheetBody><DeliverForm totalCents={current.totalCents ?? 0} cashTenderedCents={current.cashTenderedCents}
    onCancel={() => setMode('card')} onConfirm={cents => onMark(deliveredMark(current.id, cents), current)} /></SheetBody>;
  if (mode === 'fail' && current.kind === 'stop') return <SheetBody><FailForm onCancel={() => setMode('card')} onConfirm={(reason, note) => onMark(failedMark(current.id, reason, note), current)} /></SheetBody>;

  const next = nextItem(outing);
  return <StopCard key={current.key} item={current} isNext={current.key === next?.key} pendingSync={pendingKeys.has(current.key)}
    onDeliver={() => setMode('deliver')} onFail={() => setMode('fail')} onVisit={() => onMark(visitedMark(current.id), current)}
    onLeave={next?.key !== current.key ? onGoNext : undefined} leaveLabel={next ? 'Ir a la siguiente' : 'Ver resumen de la ruta'} />;
}
