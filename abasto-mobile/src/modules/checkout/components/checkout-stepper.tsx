import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Icon } from './checkout-ui';

/** Where the customer is in the purchase; the second step follows the fulfillment. */
export function CheckoutStepper({ delivering }: { delivering: boolean }) {
  const steps = ['Almacén', delivering ? 'Entrega' : 'Recolección', 'Pago', 'Final'];
  return (
    <View className="bg-surface-container-low px-4 py-2 shadow-xs">
      <View className="relative flex-row justify-between">
        <View className="absolute left-4 right-4 top-[13px] h-[2px] bg-border-warm" />
        {steps.map((step, i) => (
          <View key={step} className="items-center gap-1">
            <View className={`h-7 w-7 items-center justify-center rounded-full ${i < 2 ? 'bg-stock-green' : i === 2 ? 'bg-primary' : 'bg-surface-container-high'}`}>
              {i < 2 ? <Icon name="check" size={16} color="white" /> : <Text className={i === 2 ? 'font-bold text-white' : 'text-text-muted'}>{i + 1}</Text>}
            </View>
            <Text className={`text-[11px] font-semibold ${i === 2 ? 'text-primary' : i === 3 ? 'text-text-muted' : 'text-text-carbon'}`}>{step}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
