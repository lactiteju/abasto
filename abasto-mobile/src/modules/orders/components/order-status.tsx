import type { StoreOrder } from '@abasto/store-contracts';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { formatStepTime, orderHeadline, orderSteps, type OrderStep } from '../lib/order-progress';
import { OrderIcon } from './orders-chrome';
import { OrderStatusIcon } from './order-status-icon';
import { PayLine } from './pay-line';

const stateLabels: Record<OrderStep['state'], string> = { done: 'listo', current: 'sigue', next: 'pendiente' };
const dots: Record<OrderStep['state'], string> = {
  done: 'bg-stock-green',
  current: 'border-2 border-primary bg-white',
  next: 'border-2 border-surface-container-highest bg-white',
};

/** Headline of the order and, for deliveries, the timeline of its steps. */
export function OrderStatus({ order }: { order: StoreOrder }) {
  const headline = orderHeadline(order);
  const steps = orderSteps(order);
  return (
    <View className="gap-4 rounded-2xl border border-border-warm bg-white p-4">
      <View className="flex-row items-center gap-3">
        <OrderStatusIcon headline={headline} />
        <View className="min-w-0 flex-1">
          <Text variant="display" className="text-[18px] font-bold leading-6 text-text-carbon">{headline.title}</Text>
          {headline.detail ? <Text className="mt-0.5 text-[13px] text-text-muted">{headline.detail}</Text> : null}
        </View>
      </View>
      <PayLine order={order} />
      {steps.length > 0 && (
        <View className="border-t border-border-warm pt-4">
          {steps.map((step, index) => {
            const last = index === steps.length - 1;
            const time = step.state === 'done' && step.at ? formatStepTime(step.at) : null;
            return (
              <View key={step.title} accessible accessibilityLabel={`${step.title}, ${stateLabels[step.state]}. ${time ?? ''} ${step.detail}`} className="flex-row gap-3">
                <View className="items-center">
                  <View className={`h-5 w-5 items-center justify-center rounded-full ${dots[step.state]}`}>
                    {step.state === 'done' && <OrderIcon name="check" size={14} color="white" />}
                  </View>
                  {!last && <View className={`w-0.5 flex-1 ${step.state === 'done' ? 'bg-stock-green' : 'bg-surface-container-highest'}`} />}
                </View>
                <View className={`min-w-0 flex-1 ${last ? '' : 'pb-4'}`}>
                  <Text className={`text-[14px] leading-5 ${step.state === 'next' ? 'text-text-muted' : 'font-bold text-text-carbon'}`}>{step.title}</Text>
                  {time && <Text className="text-[12px] text-text-muted">{time}</Text>}
                  <Text className="text-[12px] text-text-muted">{step.detail}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
