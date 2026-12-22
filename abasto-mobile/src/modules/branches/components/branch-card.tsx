import type { Branch } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { AccountIcon } from '@/modules/account/components/account-ui';
import { nearestWarehouseLabel } from '../lib/branch-labels';

function CardPhoto({ branch, wide }: { branch: Branch; wide: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasPhoto = branch.photoUrl !== null && branch.photoUrl !== failedUrl;
  return (
    <View className={`items-center justify-center bg-surface-container ${!wide ? 'h-32' : hasPhoto ? 'h-40' : 'h-24'}`}>
      {hasPhoto ? (
        <Image source={{ uri: branch.photoUrl! }} accessibilityLabel={`Foto de ${branch.name}`} resizeMode="cover" onError={() => setFailedUrl(branch.photoUrl)} className="h-full w-full" />
      ) : (
        <View className="items-center gap-1">
          <AccountIcon name="store" size={36} />
          <Text className="text-[12px] text-text-muted">Sin foto</Text>
        </View>
      )}
    </View>
  );
}

/** A branch with its photo; opens its form. */
export function BranchCard({ branch, wide }: { branch: Branch; wide: boolean }) {
  const warehouse = nearestWarehouseLabel(branch);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Editar sucursal ${branch.name}`}
      onPress={() => router.push({ pathname: '/sucursal', params: { branchId: branch.id } })}
      className={`overflow-hidden rounded-2xl border border-border-warm bg-white active:opacity-80 ${wide ? 'w-full' : 'w-[260px]'}`}>
      <CardPhoto branch={branch} wide={wide} />
      <View className="gap-1 p-3.5">
        <Text numberOfLines={1} className="text-[14px] font-bold text-text-carbon">{branch.name}</Text>
        <View className="flex-row items-start gap-1.5">
          <AccountIcon name="pin" size={16} />
          <Text className="min-w-0 flex-1 text-[13px] leading-[18px] text-text-muted">{branch.address}</Text>
        </View>
        {branch.hours !== '' && <Text className="text-[12px] leading-4 text-text-muted">Horario: {branch.hours}</Text>}
        {warehouse && <Text className={`text-[12px] font-semibold leading-4 ${branch.point ? 'text-text-carbon' : 'text-primary'}`}>{warehouse}</Text>}
      </View>
    </Pressable>
  );
}
