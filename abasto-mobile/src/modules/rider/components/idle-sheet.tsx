import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { ActionButton } from './action-button';

type Props = { title: string; message: string; onRefresh: () => void; onSell?: () => void };

/** Nothing to visit: no outing at all, or an open one without stops. */
export function IdleSheet({ title, message, onRefresh, onSell }: Props) {
  return <View className="gap-3">
    <Text variant="display" className="text-center text-[20px] font-extrabold text-text-carbon">{title}</Text>
    <Text className="text-center text-[15px] text-text-muted">{message}</Text>
    {onSell && <ActionButton label="Vender" tone="green" onPress={onSell} />}
    <ActionButton label="Actualizar" tone="light" onPress={onRefresh} />
  </View>;
}
