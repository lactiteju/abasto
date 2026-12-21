import type { RiderFailReason } from '@abasto/store-contracts';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';

const reasons: RiderFailReason[] = ['No estaba', 'No quiso', 'Dirección no encontrada', 'Otro'];

type Props = { onConfirm: (reason: RiderFailReason, note: string | null) => void; onCancel: () => void };

/** "No entregado": the rider picks why; "Otro" asks for a short note. */
export function FailForm({ onConfirm, onCancel }: Props) {
  const [reason, setReason] = useState<RiderFailReason | null>(null);
  const [note, setNote] = useState('');
  const ready = reason !== null && (reason !== 'Otro' || note.trim().length > 0);

  return <View className="gap-3">
    <Text variant="display" className="text-[18px] font-bold text-text-carbon">¿Por qué no se entregó?</Text>
    <View className="gap-2">
      {reasons.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected: reason === option }} onPress={() => setReason(option)}
        className={`min-h-[52px] justify-center rounded-xl border-2 px-4 ${reason === option ? 'border-primary bg-primary-fixed' : 'border-border-warm bg-white'}`}>
        <Text className={`text-[16px] ${reason === option ? 'font-bold text-primary' : 'font-semibold text-text-carbon'}`}>{option}</Text>
      </Pressable>)}
    </View>
    {reason === 'Otro' && <TextInput accessibilityLabel="Motivo" value={note} onChangeText={setNote} maxLength={200} placeholder="Cuéntanos qué pasó" placeholderTextColor={palette.muted}
      className="min-h-[52px] rounded-xl border-2 border-border-warm bg-white px-4 text-[16px] text-text-carbon" />}
    <View className="flex-row gap-3">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onCancel} className="min-h-[56px] flex-1 items-center justify-center rounded-xl border-2 border-border-warm bg-white">
        <Text className="text-[16px] font-bold text-text-carbon">Volver</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Confirmar no entregado" disabled={!ready} onPress={() => reason && onConfirm(reason, reason === 'Otro' ? note : null)}
        className={`min-h-[56px] flex-[2] items-center justify-center rounded-xl bg-primary ${ready ? '' : 'opacity-50'}`}>
        <Text variant="display" className="text-[17px] font-extrabold text-white">No entregado</Text>
      </Pressable>
    </View>
  </View>;
}
