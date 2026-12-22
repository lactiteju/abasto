import '../global.css';

import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { persistMaxAge, queryClient, queryPersister } from '@/lib/query-client';
import { usePushDevice } from '@/modules/notifications/hooks/use-push-device';
import { useNotificationTaps } from '@/modules/notifications/hooks/use-notification-taps';
import { useSession } from '@/modules/auth/hooks/use-session';
import { useRiderRole } from '@/modules/rider/hooks/use-rider-role';
import { stopRiderTracking } from '@/modules/rider/services/end-session';
import '@/modules/rider/services/location-task';

function Routes() {
  const { isSignedIn, isPending } = useSession();
  const { role, isPending: rolePending } = useRiderRole(isSignedIn);
  const isRider = isSignedIn && role === 'rider';
  const isCustomer = isSignedIn && !isRider;
  usePushDevice(isCustomer);
  useNotificationTaps(!isPending && !isRider);
  // A session can end by itself (401): location sharing must not outlive it.
  useEffect(() => {
    if (!isPending && !isSignedIn) void stopRiderTracking();
  }, [isPending, isSignedIn]);
  if (isPending || rolePending) return null;
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Protected guard={!isSignedIn}>
      <Stack.Screen name="login" />
      <Stack.Screen name="registro-negocio" />
    </Stack.Protected>
    <Stack.Protected guard={isRider}>
      <Stack.Screen name="(rider)" />
    </Stack.Protected>
    <Stack.Protected guard={isCustomer}>
      <Stack.Screen name="index" />
      <Stack.Screen name="abarrotes" />
      <Stack.Screen name="detalle-producto" />
      <Stack.Screen name="carrito" />
      <Stack.Screen name="checkout" />
      <Stack.Screen name="pedidos-confirmados" />
      <Stack.Screen name="pedidos" />
      <Stack.Screen name="pedido" />
      <Stack.Screen name="cuenta" />
      <Stack.Screen name="sucursal" />
      <Stack.Screen name="reporte-incidencias" />
      <Stack.Screen name="explore" />
    </Stack.Protected>
  </Stack>;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    'Inter-400': require('../../assets/fonts/Inter-400.ttf'),
    'Inter-500': require('../../assets/fonts/Inter-500.ttf'),
    'Inter-600': require('../../assets/fonts/Inter-600.ttf'),
    'Inter-700': require('../../assets/fonts/Inter-700.ttf'),
    'Inter-800': require('../../assets/fonts/Inter-800.ttf'),
    'PlusJakartaSans-400': require('../../assets/fonts/PlusJakartaSans-400.ttf'),
    'PlusJakartaSans-500': require('../../assets/fonts/PlusJakartaSans-500.ttf'),
    'PlusJakartaSans-600': require('../../assets/fonts/PlusJakartaSans-600.ttf'),
    'PlusJakartaSans-700': require('../../assets/fonts/PlusJakartaSans-700.ttf'),
    'PlusJakartaSans-800': require('../../assets/fonts/PlusJakartaSans-800.ttf'),
  });

  if (!loaded) return null;
  return <PersistQueryClientProvider client={queryClient} persistOptions={{ persister: queryPersister, maxAge: persistMaxAge }}>
    <Routes />
  </PersistQueryClientProvider>;
}
