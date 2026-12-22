import { Linking, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import type { Notice } from '../lib/notice';

type Props = { notice: Notice; onDismiss: (notice: Notice) => void };

/** The single notice under the header. */
export function NoticeSlot({ notice, onDismiss }: Props) {
  const location = notice.kind === 'location';
  return <View className="flex-row items-center gap-3 rounded-2xl bg-error-container px-4 py-2">
    <Text accessibilityRole="alert" className="flex-1 text-[13px] font-semibold text-error">
      {location ? 'Ubicación desactivada: el almacén no puede ver tu ruta.' : notice.message}
    </Text>
    <Pressable accessibilityRole="button" accessibilityLabel={location ? 'Abrir ajustes' : 'Cerrar aviso'}
      onPress={() => (location ? void Linking.openSettings().catch(() => {}) : onDismiss(notice))}
      className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white px-3 active:opacity-80">
      <Text className="text-[13px] font-bold text-error">{location ? 'Abrir ajustes' : 'Cerrar'}</Text>
    </Pressable>
  </View>;
}
