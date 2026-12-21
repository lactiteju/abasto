import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { signOut } from '@/modules/auth/hooks/use-session';
import { useCartStore } from '@/shared/cart-store';
import { AccountIcon } from './account-ui';

/** Sign out, confirmed first because it empties the carts kept on this phone. */
export function SignOut() {
  const hasCart = useCartStore(state => Object.values(state.carts).some(lines => lines.length > 0));
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setPending(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      setFailed(true);
    }
    setPending(false);
  }

  if (!confirming) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => setConfirming(true)} className="h-12 flex-row items-center justify-center gap-2 rounded-full border border-border-warm active:opacity-70">
        <AccountIcon name="logout" color={palette.error} />
        <Text className="text-[14px] font-bold text-error">Cerrar sesión</Text>
      </Pressable>
    );
  }
  return (
    <View className="gap-3 rounded-2xl border border-border-warm bg-white p-4">
      <View>
        <Text variant="display" className="text-[16px] font-bold text-text-carbon">¿Cerrar sesión?</Text>
        <Text className="text-[13px] leading-[18px] text-text-muted">{hasCart ? 'Se vaciará tu carrito. ' : ''}Tus pedidos se conservan.</Text>
      </View>
      {failed && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">No se pudo cerrar la sesión. Intenta de nuevo.</Text>}
      <View className="flex-row gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Seguir en la cuenta" disabled={pending} onPress={() => setConfirming(false)} className="h-12 flex-1 items-center justify-center rounded-full border border-border-warm active:opacity-70">
          <Text className="font-bold text-text-carbon">Volver</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Sí, cerrar sesión" disabled={pending} onPress={() => void confirm()} className={`h-12 flex-1 items-center justify-center rounded-full bg-primary active:opacity-80 ${pending ? 'opacity-60' : ''}`}>
          <Text className="font-bold text-white">{pending ? 'Cerrando…' : 'Sí, cerrar'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
