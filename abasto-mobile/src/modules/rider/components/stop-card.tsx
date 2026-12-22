import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { changeDue, formatMoney } from '../lib/money';
import { isDone, type OutingItem } from '../lib/outing';
import { ActionButton } from './action-button';
import { Directions } from './directions';
import { SheetBody } from './sheet-body';
import { StopLines } from './stop-lines';

type Props = {
  item: OutingItem;
  /** It is the next pending one in route order. */
  isNext: boolean;
  /** The mark is queued and not confirmed yet. */
  pendingSync: boolean;
  onDeliver: () => void;
  onFail: () => void;
  onVisit: () => void;
  /** Present when this is not the next stop: goes to it, or to the summary when none is left. */
  onLeave?: () => void;
  leaveLabel: string;
};

/** One stop: who and where, what to collect and hand over, how to get there and the marking actions. */
export function StopCard({ item, isNext, pendingSync, onDeliver, onFail, onVisit, onLeave, leaveLabel }: Props) {
  const done = isDone(item);
  const change = item.totalCents !== null ? changeDue(item.cashTenderedCents, item.totalCents) : null;

  const actions = [
    !done && item.kind === 'stop' && <ActionButton key="deliver" label="Entregado" tone="green" onPress={onDeliver} />,
    !done && item.kind === 'stop' && <ActionButton key="fail" label="No se pudo entregar" tone="light" onPress={onFail} />,
    !done && item.kind === 'point' && <ActionButton key="visit" label="Visitado" tone="green" onPress={onVisit} />,
    onLeave && <ActionButton key="next" label={leaveLabel} tone="light" onPress={onLeave} />,
  ].filter(Boolean);

  return <SheetBody footer={actions.length ? actions : undefined}><View className="gap-3">
    <View className="flex-row items-start gap-3">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-primary"><Text variant="display" className="text-[20px] font-extrabold text-white">{item.number}</Text></View>
      <View className="flex-1 gap-0.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{isNext ? 'Siguiente parada' : `Parada ${item.number}`}</Text>
        <Text variant="display" numberOfLines={2} className="text-[20px] font-extrabold text-text-carbon">{item.title}</Text>
        {item.address ? <Text className="text-[15px] font-medium text-text-carbon">{item.address}</Text> : null}
      </View>
    </View>

    {item.references ? <View className="rounded-xl bg-surface-container-low px-4 py-2.5">
      <Text className="text-[14px] text-text-carbon">{item.references}</Text>
    </View> : null}

    {done && <View className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-4 py-2.5">
      <Text className="flex-1 text-[15px] font-bold text-text-carbon">{item.status}{item.reason ? ` · ${item.reason}` : ''}</Text>
      {pendingSync && <Text className="rounded-md bg-maize-gold px-2 py-1 text-[12px] font-bold text-maize-dark">Pendiente de enviar</Text>}
    </View>}

    {!done && item.totalCents !== null && <View className="rounded-xl bg-stock-green-bg px-4 py-2.5">
      <Text variant="display" className="text-[20px] font-extrabold text-stock-green">Cobrar {formatMoney(item.totalCents)}</Text>
      {item.cashTenderedCents !== null && <Text className="text-[14px] font-semibold text-stock-green">Paga con {formatMoney(item.cashTenderedCents)}{change !== null ? ` · cambio ${formatMoney(change)}` : ''}</Text>}
    </View>}

    <StopLines lines={item.lines} />
    <Directions destination={{ latitude: item.latitude, longitude: item.longitude }} phone={item.phone} />
  </View></SheetBody>;
}
