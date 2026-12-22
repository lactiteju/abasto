import { Image, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { AccountIcon, AccountSection } from '@/modules/account/components/account-ui';

export function BranchPhotoField({ photoUrl, onPick }: { photoUrl: string | null; onPick: () => void }) {
  const label = photoUrl ? 'Cambiar foto' : 'Elegir foto';
  return (
    <AccountSection title="Foto exterior">
      <View className="h-44 items-center justify-center overflow-hidden rounded-xl bg-surface-container">
        {photoUrl
          ? <Image source={{ uri: photoUrl }} accessibilityLabel="Foto exterior de la sucursal" resizeMode="cover" className="h-full w-full" />
          : <AccountIcon name="store" size={40} />}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPick} className="h-12 items-center justify-center rounded-full border border-border-warm active:opacity-70">
        <Text className="text-[14px] font-bold text-text-carbon">{label}</Text>
      </Pressable>
    </AccountSection>
  );
}
