import { Pressable } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useNotificationPermission } from '@/modules/notifications/hooks/use-notification-permission';
import { AccountRow, AccountSection } from './account-ui';

/** The phone's real notification permission, with the way to turn it on. Hidden where push does not exist. */
export function NotificationsSection() {
  const { permission, enable } = useNotificationPermission();
  if (permission === null || permission === 'unsupported') return null;
  const granted = permission === 'granted';
  const action = permission === 'blocked' ? 'Abrir ajustes' : 'Activar';
  return (
    <AccountSection title="Avisos" hint="Te avisamos cuando cambia el estado de tus pedidos.">
      <AccountRow icon="bell" label="En este teléfono" value={granted ? 'Activados' : 'Desactivados'}>
        {!granted && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${action} para recibir avisos`} onPress={() => void enable()} className="h-11 items-center justify-center rounded-full bg-primary px-5 active:opacity-80">
            <Text className="text-[13px] font-bold text-white">{action}</Text>
          </Pressable>
        )}
      </AccountRow>
    </AccountSection>
  );
}
