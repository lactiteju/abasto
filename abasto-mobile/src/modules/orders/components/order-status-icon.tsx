import { View } from 'react-native';
import { palette } from '@/constants/palette';
import type { OrderHeadline, OrderTone } from '../lib/order-progress';
import { OrderIcon } from './orders-chrome';

const tones: Record<OrderTone, { tint: string; color: string }> = {
  onTrack: { tint: 'bg-stock-green-bg', color: palette.stockGreen },
  onTheWay: { tint: 'bg-surface-container', color: palette.primary },
  closed: { tint: 'bg-surface-container', color: palette.muted },
  error: { tint: 'bg-surface-container', color: palette.error },
};

export function OrderStatusIcon({ headline }: { headline: OrderHeadline }) {
  const tone = tones[headline.tone];
  return (
    <View className={`h-11 w-11 items-center justify-center rounded-full ${tone.tint}`}>
      <OrderIcon name={headline.icon} size={22} color={tone.color} />
    </View>
  );
}
