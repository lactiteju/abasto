import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

export type OrderTab = 'active' | 'history';

export function OrderTabs({ tab, activeCount, onChange }: { tab: OrderTab; activeCount: number; onChange: (tab: OrderTab) => void }) {
  const tabs: [OrderTab, string][] = [['active', `Activos (${activeCount})`], ['history', 'Historial']];
  return (
    <View accessibilityRole="tablist" className="flex-row rounded-full border border-border-warm bg-white p-1">
      {tabs.map(([value, label]) => {
        const selected = value === tab;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(value)}
            className={`h-11 flex-1 items-center justify-center rounded-full active:opacity-80 ${selected ? 'bg-primary' : ''}`}>
            <Text className={`text-[13px] font-bold ${selected ? 'text-white' : 'text-text-muted'}`}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
