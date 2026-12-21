import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { statusColor } from '../lib/map-data';
import { formatMoney } from '../lib/money';
import type { OutingItem } from '../lib/outing';

type Props = {
  items: OutingItem[];
  selectedKey: string | null;
  pendingKeys: ReadonlySet<string>;
  onSelect: (item: OutingItem) => void;
  onClose: () => void;
  onSignOut: () => void;
  riderName: string;
  /** Marks still waiting to be sent: signing out now would lose them. */
  signOutBlocked: boolean;
  /** Model A only: opens today's sales. */
  onOpenSales?: () => void;
};

/** Full list of stops/points of the outing; tapping one makes it the card on the map. */
export function StopsList({ items, selectedKey, pendingKeys, onSelect, onClose, onSignOut, riderName, signOutBlocked, onOpenSales }: Props) {
  return <View accessibilityLabel="Lista de paradas" style={{ zIndex: 20 }} className="absolute inset-0 bg-surface">
    <View className="flex-row items-center justify-between border-b border-border-warm px-4 py-3">
      <View>
        <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">Paradas</Text>
        <Text className="text-[13px] text-text-muted">{riderName}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar lista" onPress={onClose} className="min-h-[48px] justify-center rounded-xl bg-primary px-5">
        <Text className="text-[15px] font-bold text-white">Ver mapa</Text>
      </Pressable>
    </View>
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      {items.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={`Parada ${item.number}: ${item.title}`} onPress={() => onSelect(item)}
        className={`min-h-[64px] flex-row items-center gap-3 rounded-xl border-2 bg-white p-3 ${item.key === selectedKey ? 'border-primary' : 'border-border-warm'}`}>
        <View style={{ backgroundColor: statusColor[item.status] }} className="h-10 w-10 items-center justify-center rounded-full"><Text variant="display" className="text-[17px] font-extrabold text-white">{item.number}</Text></View>
        <View className="flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold text-text-carbon">{item.title}</Text>
          {item.address ? <Text numberOfLines={1} className="text-[13px] text-text-muted">{item.address}</Text> : null}
          <Text className="text-[13px] font-semibold text-text-carbon">{item.status}{item.reason ? ` · ${item.reason}` : ''}</Text>
        </View>
        <View className="items-end gap-1">
          {item.totalCents !== null && <Text className="text-[15px] font-bold text-text-carbon">{formatMoney(item.totalCents)}</Text>}
          {pendingKeys.has(item.key) && <Text className="rounded-md bg-maize-gold px-2 py-0.5 text-[11px] font-bold text-maize-dark">Pendiente de enviar</Text>}
        </View>
      </Pressable>)}
      {!items.length && <Text className="py-8 text-center text-[15px] text-text-muted">No hay paradas para hoy.</Text>}
      {onOpenSales && <Pressable accessibilityRole="button" accessibilityLabel="Ventas de hoy" onPress={onOpenSales} className="mt-2 min-h-[52px] items-center justify-center rounded-xl bg-stock-green"><Text className="text-[15px] font-bold text-white">Ventas de hoy</Text></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={onSignOut} className={`mt-4 min-h-[52px] items-center justify-center rounded-xl border-2 border-border-warm bg-white ${signOutBlocked ? 'opacity-50' : ''}`}>
        <Text className="text-[15px] font-bold text-text-carbon">Cerrar sesión</Text>
      </Pressable>
      {signOutBlocked && <Text accessibilityRole="alert" className="text-center text-[13px] font-semibold text-error">Tienes marcas pendientes de enviar. Espera a tener señal antes de cerrar sesión.</Text>}
    </ScrollView>
  </View>;
}
