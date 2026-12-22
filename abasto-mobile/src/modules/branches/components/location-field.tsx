import type { MapPoint } from '@abasto/store-contracts';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { StateMessage } from '@/components/ui/StateMessage';
import { AccountSection } from '@/modules/account/components/account-ui';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { useCurrentLocation } from '../hooks/use-current-location';
import { initialView } from '../lib/initial-view';
import { CenterPin } from './center-pin';
import PinMap from './pin-map';

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** The pin stays at the center while the map moves; only "Fijar aquí" records it. */
export function LocationField({ point, onFix }: { point: MapPoint | null; onFix: (point: MapPoint) => void }) {
  const { warehouse, isPending } = useWarehouses();
  const location = useCurrentLocation();
  const center = useRef<MapPoint | null>(null);
  const [moved, setMoved] = useState(false);
  // The center is only known once the map stops, so fixing waits for it.
  const [moving, setMoving] = useState(false);
  const view = initialView(point, warehouse?.point);
  // The map reads its first view once, so wait for the warehouse when there is no saved pin.
  const waiting = !point && isPending;

  function onCenterChange(next: MapPoint) {
    center.current = next;
    setMoving(false);
    setMoved(!point || round(next.lat) !== round(point.lat) || round(next.lng) !== round(point.lng));
  }
  function fix() {
    const [lng, lat] = view.center;
    const chosen = center.current ?? { lat, lng };
    onFix({ lat: round(chosen.lat), lng: round(chosen.lng) });
    setMoved(false);
  }

  return (
    <AccountSection title="Punto en el mapa" hint="Mueve el mapa hasta que el pin quede sobre tu sucursal y toca «Fijar aquí».">
      {waiting ? <StateMessage kind="loading" message="Cargando el mapa…" /> : (
        <View className="h-64 overflow-hidden rounded-xl bg-surface-container">
          <PinMap initialView={view} target={location.target} onMoveStart={() => setMoving(true)} onCenterChange={onCenterChange} />
          <CenterPin />
        </View>
      )}
      <Text accessibilityLiveRegion="polite" className="text-[12px] leading-4 text-text-muted">
        {!point ? 'Todavía no has fijado el punto.' : moved ? 'El punto sigue donde lo fijaste. Toca «Fijar aquí» para moverlo.' : 'Punto fijado. Guarda para conservarlo.'}
      </Text>
      {location.problem && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{location.problem}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="Usar mi ubicación actual" disabled={waiting || location.locating} onPress={() => void location.locate()} className={`min-h-12 items-center justify-center rounded-full border border-border-warm px-3 active:opacity-70 ${location.locating ? 'opacity-60' : ''}`}>
        <Text className="text-[14px] font-bold text-text-carbon">{location.locating ? 'Buscando tu ubicación…' : 'Usar mi ubicación actual'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Fijar aquí" disabled={waiting || moving} onPress={fix} className={`h-12 items-center justify-center rounded-full bg-primary active:opacity-80 ${moving ? 'opacity-60' : ''}`}>
        <Text className="text-[15px] font-bold text-white">Fijar aquí</Text>
      </Pressable>
    </AccountSection>
  );
}
