import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

type Target = { pathname: '/pedido'; params: { orderId: string } } | '/registro-negocio';

/** Notifications carry `{ orderId }` (open that order) or `{ registrationId }` (registration status). */
export function targetOf(data: unknown): Target | null {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  if (typeof payload.orderId === 'string') return { pathname: '/pedido', params: { orderId: payload.orderId } };
  if (typeof payload.registrationId === 'string') return '/registro-negocio';
  return null;
}

/** Opens the right screen when a notification is tapped, including the one that launched the app. */
export function useNotificationTaps(ready: boolean) {
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const target = targetOf(response?.notification.request.content.data);
      if (target) router.push(target);
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready]);
}
