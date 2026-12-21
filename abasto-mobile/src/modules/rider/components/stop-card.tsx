import { Linking, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { changeDue, formatMoney } from '../lib/money';
import { googleMapsUrl, telUrl, wazeUrl } from '../lib/nav-links';
import { isDone, type OutingItem } from '../lib/outing';

type Props = {
  item: OutingItem;
  /** The mark is queued and not confirmed yet. */
  pendingSync: boolean;
  onDeliver: () => void;
  onFail: () => void;
  onVisit: () => void;
};

const open = (url: string) => void Linking.openURL(url).catch(() => {});

function ActionButton({ label, onPress, tone }: { label: string; onPress: () => void; tone: 'green' | 'red' | 'light' }) {
  const style = tone === 'green' ? 'bg-stock-green' : tone === 'red' ? 'bg-primary' : 'border-2 border-border-warm bg-white';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className={`min-h-[56px] flex-1 items-center justify-center rounded-xl px-2 ${style}`}>
    <Text variant="display" className={`text-[16px] font-extrabold ${tone === 'light' ? 'text-text-carbon' : 'text-white'}`}>{label}</Text>
  </Pressable>;
}

/** The "next stop" card: who, where, how much, call / navigate and the marking actions. */
export function StopCard({ item, pendingSync, onDeliver, onFail, onVisit }: Props) {
  const done = isDone(item);
  const change = item.totalCents !== null ? changeDue(item.cashTenderedCents, item.totalCents) : null;
  const destination = { latitude: item.latitude, longitude: item.longitude };

  return <View className="gap-3">
    <View className="flex-row items-start gap-3">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-primary"><Text variant="display" className="text-[20px] font-extrabold text-white">{item.number}</Text></View>
      <View className="flex-1 gap-0.5">
        <Text variant="display" numberOfLines={2} className="text-[20px] font-extrabold text-text-carbon">{item.title}</Text>
        {item.address ? <Text className="text-[15px] font-medium text-text-carbon">{item.address}</Text> : null}
        {item.references ? <Text className="text-[13px] text-text-muted">{item.references}</Text> : null}
      </View>
      {item.totalCents !== null && <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">{formatMoney(item.totalCents)}</Text>}
    </View>

    {item.cashTenderedCents !== null && !done && <View className="rounded-xl bg-stock-green-bg px-4 py-2.5">
      <Text className="text-[15px] font-bold text-stock-green">Paga con {formatMoney(item.cashTenderedCents)}{change !== null ? ` → cambio ${formatMoney(change)}` : ''}</Text>
    </View>}

    {done && <View className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-4 py-2.5">
      <Text className="flex-1 text-[15px] font-bold text-text-carbon">{item.status}{item.reason ? ` · ${item.reason}` : ''}</Text>
      {pendingSync && <Text className="rounded-md bg-maize-gold px-2 py-1 text-[12px] font-bold text-maize-dark">Pendiente de enviar</Text>}
    </View>}

    <View className="flex-row gap-3">
      {item.phone ? <ActionButton label="Llamar" tone="light" onPress={() => open(telUrl(item.phone))} /> : null}
      <ActionButton label="Google Maps" tone="light" onPress={() => open(googleMapsUrl(destination))} />
      <ActionButton label="Waze" tone="light" onPress={() => open(wazeUrl(destination))} />
    </View>

    {!done && item.kind === 'stop' && <View className="flex-row gap-3">
      <ActionButton label="No entregado" tone="red" onPress={onFail} />
      <ActionButton label="Entregado" tone="green" onPress={onDeliver} />
    </View>}
    {!done && item.kind === 'point' && <View className="flex-row gap-3"><ActionButton label="Visitado" tone="green" onPress={onVisit} /></View>}
  </View>;
}
