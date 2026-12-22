import { TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { palette } from '@/constants/palette';
import { cashNote, cleanAmount } from '../lib/cash';
import { Heading, Icon } from './checkout-ui';

type Props = { totalCents: number | null; cash: string; onCash: (value: string) => void; delivering: boolean };

/** Cash is the only way to pay; the customer may say with how much, to know the change. */
export function PaymentCard({ totalCents, cash, onCash, delivering }: Props) {
  const note = cashNote(cash, totalCents);
  return (
    <Card>
      <View className="mb-2"><Heading icon="money">Forma de pago</Heading></View>
      <View className="flex-row items-start gap-2">
        <Icon name="done" color={palette.stockGreen} />
        <View className="min-w-0 flex-1">
          <Text className="text-[14px] font-bold text-text-carbon">{delivering ? 'Efectivo al recibir' : 'Efectivo al recoger'}</Text>
          <Text className="mt-0.5 text-[12px] leading-4 text-text-muted">
            {delivering ? 'Paga en efectivo al repartidor cuando recibas tu pedido.' : 'Paga en el almacén cuando recojas tu pedido.'}
          </Text>
        </View>
      </View>
      <View className="mt-3 flex-row items-center justify-between gap-2 border-t border-border-warm pt-3">
        <Text className="min-w-0 flex-1 text-[13px] font-bold text-text-carbon">¿Con cuánto pagarás? <Text className="text-[13px] text-text-muted">(opcional)</Text></Text>
        <Field className="w-36 border border-border-warm px-3">
          <Text className="text-text-muted">$</Text>
          <TextInput accessibilityLabel="Monto en efectivo" keyboardType="decimal-pad" value={cash} onChangeText={value => onCash(cleanAmount(value))} className="min-h-11 min-w-0 flex-1 py-1.5 text-right text-[15px] font-bold text-text-carbon" />
        </Field>
      </View>
      {note && <Text className={`mt-2 text-right text-[14px] font-bold ${note.short ? 'text-error' : 'text-stock-green'}`}>{note.text}</Text>}
    </Card>
  );
}
