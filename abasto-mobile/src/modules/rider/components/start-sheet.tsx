import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { formatMoney } from '../lib/money';
import { durationText, type startSummary } from '../lib/start';
import { ActionButton } from './action-button';

type Props = { summary: ReturnType<typeof startSummary>; onStart: () => void };

/** Shown before any location permission is asked: what the route is and what will be shared. */
export function StartSheet({ summary, onStart }: Props) {
  const { stops, distanceKm, durationMin, cashCents } = summary;
  const facts = [
    `${stops} ${stops === 1 ? 'parada' : 'paradas'}`,
    distanceKm !== null ? `${Math.round(distanceKm * 10) / 10} km` : null,
    durationMin !== null ? `${durationText(durationMin)} aprox.` : null,
  ].filter(Boolean).join(' · ');

  return <View className="gap-3">
    <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">Tu ruta de hoy</Text>
    <Text className="text-[15px] font-semibold text-text-carbon">{facts}</Text>
    {cashCents > 0 && <View className="rounded-xl bg-stock-green-bg px-4 py-2.5">
      <Text className="text-[15px] font-bold text-stock-green">Por cobrar en efectivo: {formatMoney(cashCents)}</Text>
    </View>}
    <Text className="text-[14px] text-text-muted">Al empezar, compartes tu ubicación con el almacén, incluso con la app cerrada o en segundo plano, hasta que termine la ruta.</Text>
    <ActionButton label="Empezar ruta" tone="green" onPress={onStart} />
  </View>;
}
