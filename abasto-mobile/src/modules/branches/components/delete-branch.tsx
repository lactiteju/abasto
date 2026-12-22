import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

export function DeleteBranch({ removing, disabled, onConfirm }: { removing: boolean; disabled: boolean; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Eliminar sucursal" disabled={disabled} onPress={() => setConfirming(true)} className="h-12 items-center justify-center rounded-full border border-border-warm active:opacity-70">
        <Text className="text-[14px] font-bold text-error">Eliminar sucursal</Text>
      </Pressable>
    );
  }
  return (
    <View className="gap-3 rounded-2xl border border-border-warm bg-white p-4">
      <View>
        <Text variant="display" className="text-[16px] font-bold text-text-carbon">¿Eliminar esta sucursal?</Text>
        <Text className="text-[13px] text-text-muted">Tus pedidos anteriores no cambian.</Text>
      </View>
      <View className="flex-row gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Conservar sucursal" onPress={() => setConfirming(false)} className="h-12 flex-1 items-center justify-center rounded-full border border-border-warm active:opacity-70">
          <Text className="font-bold text-text-carbon">Conservar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Sí, eliminar sucursal" disabled={disabled} onPress={onConfirm} className={`h-12 flex-1 items-center justify-center rounded-full bg-primary active:opacity-80 ${disabled ? 'opacity-60' : ''}`}>
          <Text className="font-bold text-white">{removing ? 'Eliminando…' : 'Sí, eliminar'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
