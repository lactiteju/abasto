import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { formatMoney } from '../lib/money';
import type { endSummary } from '../lib/summary';
import { ActionButton } from './action-button';

type Props = { summary: ReturnType<typeof endSummary>; unsent: number; onRefresh: () => void };

function Row({ label, value }: { label: string; value: string | number }) {
  return <View className="flex-row justify-between gap-3">
    <Text className="flex-1 text-[15px] text-text-muted">{label}</Text>
    <Text className="text-[15px] font-bold text-text-carbon">{value}</Text>
  </View>;
}

/** "Ruta terminada": what happened and what is left to do at the warehouse. */
export function EndSheet({ summary, unsent, onRefresh }: Props) {
  const { delivered, failed, visited, cashCents } = summary;
  return <View className="gap-3">
    <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">Ruta terminada</Text>
    <View className="gap-1.5 rounded-2xl border border-border-warm bg-white p-4">
      {delivered > 0 && <Row label="Entregados" value={delivered} />}
      {failed > 0 && <Row label="No entregados" value={failed} />}
      {visited > 0 && <Row label="Visitados" value={visited} />}
      {delivered + failed > 0 && <Row label="Efectivo de entregas" value={formatMoney(cashCents)} />}
      {failed > 0 && <Row label="Pedidos por regresar al almacén" value={failed} />}
      {unsent > 0 && <Row label="Marcas o ventas sin enviar" value={unsent} />}
    </View>
    <Text className="text-[14px] text-text-muted">Regresa al almacén para liquidar.</Text>
    <ActionButton label="Actualizar" tone="light" onPress={onRefresh} />
  </View>;
}
