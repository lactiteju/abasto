import { View } from 'react-native';
import type { OrderStep } from '../lib/order-progress';

/** "Paso 2 de 4: Repartidor asignado": the last step reached. */
export function progressLabel(steps: OrderStep[]) {
  const reached = steps.filter(step => step.state === 'done').length;
  return `Paso ${reached} de ${steps.length}: ${steps[reached - 1]?.title ?? ''}`;
}

export function OrderProgressBar({ steps }: { steps: OrderStep[] }) {
  return (
    <View accessible accessibilityLabel={progressLabel(steps)} className="flex-row gap-1">
      {steps.map(step => (
        <View key={step.title} className={`h-1.5 flex-1 rounded-full ${step.state === 'done' ? 'bg-stock-green' : 'bg-surface-container-highest'}`} />
      ))}
    </View>
  );
}
