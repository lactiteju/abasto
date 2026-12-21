import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useMe } from '../hooks/use-me';
import { AccountIcon } from './account-ui';

type Place = { address: string; photoUrl: string | null };

function PlaceCard({ place, title, wide }: { place: Place; title: string; wide: boolean }) {
  const [failed, setFailed] = useState(false);
  const hasPhoto = place.photoUrl !== null && !failed;
  return (
    <View className={`overflow-hidden rounded-2xl border border-border-warm bg-white ${wide ? 'w-full' : 'w-[260px]'}`}>
      <View className={`items-center justify-center bg-surface-container ${!wide ? 'h-32' : hasPhoto ? 'h-40' : 'h-24'}`}>
        {hasPhoto ? (
          <Image source={{ uri: place.photoUrl! }} accessibilityLabel={`Foto de ${title}`} resizeMode="cover" onError={() => setFailed(true)} className="h-full w-full" />
        ) : (
          <View className="items-center gap-1">
            <AccountIcon name="store" size={36} />
            <Text className="text-[12px] text-text-muted">Sin foto</Text>
          </View>
        )}
      </View>
      <View className="gap-1 p-3.5">
        <Text numberOfLines={1} className="text-[14px] font-bold text-text-carbon">{title}</Text>
        <View className="flex-row items-start gap-1.5">
          <AccountIcon name="pin" size={16} />
          <Text className="min-w-0 flex-1 text-[13px] leading-[18px] text-text-muted">{place.address}</Text>
        </View>
      </View>
    </View>
  );
}

/** The customer's places with their photo; several scroll sideways. */
export function LocationsSection() {
  const me = useMe();
  const places = me.data?.locations ?? [];
  if (!me.data || places.length === 0) return null;
  const single = places.length === 1;
  const cards = places.map((place, index) => (
    <PlaceCard key={`${index}-${place.address}`} place={place} wide={single} title={single ? me.data.customerName : `Local ${index + 1}`} />
  ));
  return (
    <View className="mt-2 gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="display" accessibilityRole="header" className="text-[16px] font-bold text-text-carbon">{single ? 'Mi local' : 'Mis locales'}</Text>
        {!single && <Text className="text-[12px] text-text-muted">{places.length} registrados</Text>}
      </View>
      {single ? cards : <ScrollView horizontal showsHorizontalScrollIndicator={false}><View className="flex-row gap-3">{cards}</View></ScrollView>}
    </View>
  );
}
