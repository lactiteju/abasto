import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Card } from '@/components/ui/Card';
import { SelectableOption } from '@/components/ui/SelectableOption';
import { palette } from '@/constants/palette';
import type { DeliveryForm } from '../hooks/use-delivery-form';
import { Heading, Icon, Radio } from './checkout-ui';
import { DeliveryDetails } from './delivery-details';

export type Mode = 'pickup' | 'delivery';

function ModeChoice({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <View className="mb-2 flex-row gap-2">
      {([['pickup', 'Recoger', 'store'], ['delivery', 'Reparto', 'truck']] as const).map(([value, label, icon]) => {
        const selected = mode === value;
        return (
          <SelectableOption key={value} selected={selected} onPress={() => onMode(value)} accessibilityLabel={value === 'pickup' ? 'Recoger en el almacén' : 'Reparto a domicilio'} className={`flex-1 flex-row items-center gap-2 rounded-lg p-2 ${selected ? 'bg-surface-container-low' : 'bg-surface-container opacity-75'}`}>
            <Radio selected={selected} />
            <Icon name={icon} size={18} />
            <Text className="text-[14px] font-bold text-text-carbon">{label}</Text>
          </SelectableOption>
        );
      })}
    </View>
  );
}

type Props = { warehouseName?: string; canDeliver: boolean; mode: Mode; onMode: (mode: Mode) => void; form: DeliveryForm };

/** Pick up at the warehouse or deliver at home. */
export function FulfillmentCard({ warehouseName, canDeliver, mode, onMode, form }: Props) {
  return (
    <Card>
      {canDeliver && <ModeChoice mode={mode} onMode={onMode} />}
      {mode === 'pickup' ? (
        <>
          <View className="mb-2"><Heading icon="clock">Recolección</Heading></View>
          <View className="flex-row items-start gap-1 rounded-lg bg-stock-green-bg p-2">
            <Icon name="consolidated" color={palette.stockGreen} />
            <View className="min-w-0 flex-1">
              <Text className="text-[14px] font-bold text-stock-green">Recoger no cuesta</Text>
              <Text className="text-[14px] leading-[18px] text-text-carbon">Te guardamos tu pedido en {warehouseName ?? 'el almacén'}. Pasa por él y págalo en efectivo antes de la fecha límite.</Text>
            </View>
          </View>
        </>
      ) : (
        <>
          <View className="mb-2"><Heading icon="pin">Dirección de entrega</Heading></View>
          <DeliveryDetails form={form} onPickup={() => onMode('pickup')} />
        </>
      )}
    </Card>
  );
}
