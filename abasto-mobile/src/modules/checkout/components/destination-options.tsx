import type { Branch } from '@abasto/store-contracts';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { otherDestination, type Destination } from '../lib/destination';

type Props = { branches: Branch[]; destination: Destination; onChoose: (choice: string) => void };

function Option({ title, detail, checked, onPress }: { title: string; detail?: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={checked}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      onPress={onPress}
      className={`min-h-12 flex-row items-center gap-3 rounded-xl border px-3 py-2 active:opacity-70 ${checked ? 'border-primary bg-primary-fixed' : 'border-border-warm'}`}>
      <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${checked ? 'border-primary' : 'border-border-warm'}`}>
        {checked && <View className="h-2.5 w-2.5 rounded-full bg-primary" />}
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-semibold text-text-carbon">{title}</Text>
        {!!detail && <Text className="text-[12px] text-text-muted">{detail}</Text>}
      </View>
    </Pressable>
  );
}

/** The saved branches plus "Otra dirección". */
export function DestinationOptions({ branches, destination, onChoose }: Props) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="¿A dónde lo llevamos?" className="gap-2">
      {branches.map(branch => (
        <Option
          key={branch.id}
          title={branch.name}
          detail={branch.address}
          checked={destination.kind === 'branch' && destination.branch.id === branch.id}
          onPress={() => onChoose(branch.id)}
        />
      ))}
      <Option title="Otra dirección" checked={destination.kind === 'other'} onPress={() => onChoose(otherDestination)} />
    </View>
  );
}
