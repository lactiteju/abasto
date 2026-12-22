import type { StoreOrder } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import { palette } from '@/constants/palette';
import { orderCode } from '@/shared/order-labels';
import { money } from '@/shared/presentations';
import { orderHeadline, orderSteps } from '../lib/order-progress';
import { unitsLabel } from '../lib/order-summary';
import { OrderIcon } from './orders-chrome';
import { OrderProgressBar, progressLabel } from './order-progress-bar';
import { OrderStatusIcon } from './order-status-icon';
import { ReorderButton } from './reorder-button';

const maxPhotos = 4;

/** One order in the list: its summary opens the detail; reordering is a separate button below. */
export function OrderCard({ order }: { order: StoreOrder }) {
  const headline = orderHeadline(order);
  const steps = order.status === 'Reservado' ? orderSteps(order) : [];
  const hidden = order.lines.length - maxPhotos;
  const label = [
    `Ver pedido ${orderCode(order.id)}`,
    headline.title,
    headline.detail,
    steps.length > 0 ? progressLabel(steps) : '',
    unitsLabel(order),
    money(order.totalCents),
  ].filter(Boolean).join('. ');

  return (
    <View className="gap-3 rounded-2xl border border-border-warm bg-white p-3.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => router.push({ pathname: '/pedido', params: { orderId: order.id } })}
        className="gap-3 active:opacity-80">
        <View className="flex-row items-center gap-3">
          <OrderStatusIcon headline={headline} />
          <View className="min-w-0 flex-1">
            <Text variant="display" className="text-[16px] font-bold leading-5 text-text-carbon">{headline.title}</Text>
            {headline.detail ? <Text numberOfLines={2} className="mt-0.5 text-[13px] text-text-muted">{headline.detail}</Text> : null}
          </View>
          <OrderIcon name="chevron" color={palette.muted} />
        </View>
        {steps.length > 0 && <OrderProgressBar steps={steps} />}
        <View className="flex-row gap-2">
          {order.lines.slice(0, maxPhotos).map(line => (
            <View key={line.id} className="h-12 w-12 overflow-hidden rounded-lg border border-border-warm bg-white">
              <ProductImage uri={line.imageUrl ?? null} iconSize={20} className="h-full w-full" />
            </View>
          ))}
          {hidden > 0 && (
            <View className="h-12 w-12 items-center justify-center rounded-lg bg-surface-container">
              <Text className="text-[13px] font-bold text-text-carbon">+{hidden}</Text>
            </View>
          )}
        </View>
        <View className="flex-row items-center justify-between gap-2 border-t border-border-warm pt-2.5">
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[12px] text-text-muted">{orderCode(order.id)} · {unitsLabel(order)}</Text>
          <Text variant="display" className="text-[16px] font-extrabold text-text-carbon">{money(order.totalCents)}</Text>
        </View>
      </Pressable>
      <ReorderButton order={order} />
    </View>
  );
}
