import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { ActionButton } from './action-button';

type Props = { unsent: number; activeOuting: boolean; onSignOut: () => void };

/** "Cerrar sesión": blocked while something is unsent, confirmed during an active outing. */
export function SignOutRow({ unsent, activeOuting, onSignOut }: Props) {
  const [confirming, setConfirming] = useState(false);
  const blocked = unsent > 0;

  if (confirming && !blocked) return <View className="mt-4 gap-2 rounded-2xl border border-border-warm bg-white p-4">
    <Text accessibilityRole="alert" className="text-[15px] font-bold text-text-carbon">Dejarás de compartir tu ubicación</Text>
    <View className="flex-row gap-3">
      <ActionButton grow tone="light" label="Seguir en ruta" onPress={() => setConfirming(false)} />
      <ActionButton grow tone="red" label="Sí, cerrar sesión" onPress={onSignOut} />
    </View>
  </View>;

  return <View className="mt-4 gap-2">
    <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" accessibilityState={{ disabled: blocked }} disabled={blocked}
      onPress={() => (activeOuting ? setConfirming(true) : onSignOut())}
      className={`min-h-[52px] items-center justify-center rounded-xl border-2 border-border-warm bg-white active:opacity-80 ${blocked ? 'opacity-50' : ''}`}>
      <Text className="text-[15px] font-bold text-text-carbon">Cerrar sesión</Text>
    </Pressable>
    {blocked && <Text accessibilityRole="alert" className="text-center text-[13px] font-semibold text-error">Tienes marcas o ventas sin enviar. Espera a tener señal antes de cerrar sesión.</Text>}
  </View>;
}
