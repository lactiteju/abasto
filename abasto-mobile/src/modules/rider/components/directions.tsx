import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useNavApp, type NavApp } from '../hooks/use-nav-app';
import { googleMapsUrl, telUrl, wazeUrl, type Coordinate } from '../lib/nav-links';
import { ActionButton } from './action-button';

const apps: Record<NavApp, { name: string; url: (to: Coordinate) => string }> = {
  google: { name: 'Google Maps', url: googleMapsUrl },
  waze: { name: 'Waze', url: wazeUrl },
};

const open = (url: string) => void Linking.openURL(url).catch(() => {});

/** "Cómo llegar" (asks for the maps app once) and "Llamar". */
export function Directions({ destination, phone }: { destination: Coordinate; phone: string }) {
  const { app, remember } = useNavApp();
  const [choosing, setChoosing] = useState(false);

  function choose(next: NavApp) {
    remember(next);
    setChoosing(false);
    open(apps[next].url(destination));
  }

  return <View className="gap-1">
    {choosing ? <View className="gap-2">
      <Text className="text-[13px] font-semibold text-text-muted">¿Con qué app quieres ir?</Text>
      <View className="flex-row gap-3">
        <ActionButton grow tone="light" label="Google Maps" onPress={() => choose('google')} />
        <ActionButton grow tone="light" label="Waze" onPress={() => choose('waze')} />
      </View>
    </View> : <View className="flex-row gap-3">
      <ActionButton grow tone="light" label="Cómo llegar" onPress={() => (app ? open(apps[app].url(destination)) : setChoosing(true))} />
      {phone ? <ActionButton grow tone="light" label="Llamar" onPress={() => open(telUrl(phone))} /> : null}
    </View>}
    {app && !choosing && <Pressable accessibilityRole="button" accessibilityLabel="Cambiar app de mapas" onPress={() => setChoosing(true)} className="min-h-[44px] justify-center self-start">
      <Text className="text-[13px] text-text-muted">Abre en {apps[app].name} · <Text className="text-[13px] font-bold text-primary">Cambiar</Text></Text>
    </Pressable>}
  </View>;
}
