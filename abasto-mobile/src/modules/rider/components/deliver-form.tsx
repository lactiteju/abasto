import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { centsToInput, changeDue, formatMoney, parseMoneyToCents } from '../lib/money';

type Props = {
  totalCents: number;
  cashTenderedCents: number | null;
  onConfirm: (cashReportedCents: number) => void;
  onCancel: () => void;
};

/** "Entregado": cash collected, prefilled with the order total, and the change owed against what the customer pays with. */
export function DeliverForm({ totalCents, cashTenderedCents, onConfirm, onCancel }: Props) {
  const [text, setText] = useState(centsToInput(totalCents));
  const cents = parseMoneyToCents(text);
  const change = cents === null ? null : changeDue(cashTenderedCents, cents);

  return <View className="gap-3">
    <Text variant="display" className="text-[18px] font-bold text-text-carbon">Entregar pedido</Text>
    <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
      <Text className="text-[15px] font-semibold text-text-muted">Total del pedido</Text>
      <Text variant="display" className="text-[20px] font-extrabold text-text-carbon">{formatMoney(totalCents)}</Text>
    </View>
    <View className="gap-1">
      <Text className="text-[12px] font-bold uppercase tracking-wider text-text-muted">Efectivo cobrado</Text>
      <View className="flex-row items-center rounded-xl border-2 border-primary bg-white px-4">
        <Text className="text-[22px] font-bold text-text-carbon">$</Text>
        <TextInput accessibilityLabel="Efectivo cobrado" keyboardType="decimal-pad" value={text} onChangeText={setText} selectTextOnFocus placeholderTextColor={palette.muted}
          className="min-w-0 flex-1 py-3 pl-2 text-[26px] font-bold text-text-carbon outline-none" />
      </View>
    </View>
    {cashTenderedCents !== null && <View accessibilityLabel="Cambio" className="rounded-xl bg-stock-green-bg px-4 py-3">
      <Text className="text-[15px] font-semibold text-stock-green">Paga con {formatMoney(cashTenderedCents)}</Text>
      <Text variant="display" className="text-[22px] font-extrabold text-stock-green">{change === null ? 'Sin cambio' : `Cambio: ${formatMoney(change)}`}</Text>
    </View>}
    {cents === null && <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">Escribe un monto válido.</Text>}
    <View className="flex-row gap-3">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onCancel} className="min-h-[56px] flex-1 items-center justify-center rounded-xl border-2 border-border-warm bg-white">
        <Text className="text-[16px] font-bold text-text-carbon">Volver</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Confirmar entrega" disabled={cents === null} onPress={() => cents !== null && onConfirm(cents)}
        className={`min-h-[56px] flex-[2] items-center justify-center rounded-xl bg-stock-green ${cents === null ? 'opacity-50' : ''}`}>
        <Text variant="display" className="text-[17px] font-extrabold text-white">Confirmar entrega</Text>
      </Pressable>
    </View>
  </View>;
}
