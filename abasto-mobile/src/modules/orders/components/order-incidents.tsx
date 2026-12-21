import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useIncidents } from '../hooks/use-incidents';

/** Problems already reported on this order, with their outcome. */
export function OrderIncidents({ orderId }: { orderId: string }) {
  const { data } = useIncidents();
  const incidents = (data ?? []).filter(item => item.orderId === orderId);
  if (incidents.length === 0) return null;
  return (
    <View className="rounded-2xl border border-border-warm bg-white px-4 pb-1 pt-4">
      <Text variant="display" className="text-[16px] font-bold text-text-carbon">Problemas reportados</Text>
      {incidents.map((item, index) => (
        <View key={item.id} className={`gap-0.5 py-3 ${index === incidents.length - 1 ? '' : 'border-b border-border-warm'}`}>
          <View className="flex-row items-start justify-between gap-2">
            <Text numberOfLines={2} className="min-w-0 flex-1 text-[13px] font-semibold text-text-carbon">{item.type}: {item.productName}</Text>
            <Text accessibilityLabel={`Estado: ${item.status}`} className={`text-[12px] font-bold ${item.status === 'Resuelta' ? 'text-stock-green' : 'text-text-carbon'}`}>{item.status}</Text>
          </View>
          <Text className="text-[12px] text-text-muted">{item.quantity} × {item.presentationName}{item.resolution ? ` · ${item.resolution}` : ''}</Text>
          {item.note ? <Text className="text-[12px] text-text-carbon">{item.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}
