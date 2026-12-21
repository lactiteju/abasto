import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { StateMessage } from '@/components/ui/StateMessage';
import { useMe } from '../hooks/use-me';
import { initials } from '../lib/initials';
import { AccountRow } from './account-ui';

/** Who is signed in and the contact data the warehouse has on file. */
export function ProfileCard() {
  const me = useMe();
  if (!me.data) {
    return me.isError
      ? <StateMessage kind="error" message="No se pudo cargar tu cuenta." onRetry={() => void me.refetch()} />
      : <StateMessage kind="loading" message="Cargando tu cuenta…" />;
  }
  // A cached answer from before these fields existed may lack them.
  const { customerName, contact, phone } = me.data;
  return (
    <View className="gap-4 rounded-2xl border border-border-warm bg-white p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-primary">
          <Text variant="display" className="text-[18px] font-bold text-white">{initials(customerName)}</Text>
        </View>
        <Text variant="display" accessibilityRole="header" numberOfLines={2} className="min-w-0 flex-1 text-[20px] font-bold leading-6 text-text-carbon">{customerName}</Text>
      </View>
      <View className="gap-3 border-t border-border-warm pt-4">
        <AccountRow icon="person" label="Contacto" value={contact || 'Sin registrar'} />
        <AccountRow icon="phone" label="Teléfono" value={phone || 'Sin registrar'} />
      </View>
      <Text className="text-[12px] leading-4 text-text-muted">¿Algún dato cambió? Pide a tu almacén que lo actualice.</Text>
    </View>
  );
}
