import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { queryClient } from '@/lib/query-client';
import { ordersKey } from '@/modules/orders/hooks/use-orders';

type Target = { pathname: '/pedido'; params: { orderId: string } } | '/registro-negocio';

/** Notifications carry `{ orderId }` (open that order) or `{ registrationId }` (registration status). */
export function targetOf(data: unknown): Target | null {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  if (typeof payload.orderId === 'string') return { pathname: '/pedido', params: { orderId: payload.orderId } };
  if (typeof payload.registrationId === 'string') return '/registro-negocio';
  return null;
}

/** A notification about an order means the cached list is out of date. */
function refreshOrders(data: unknown) {
  if (data && typeof data === 'object' && 'orderId' in data) void queryClient.invalidateQueries({ queryKey: ordersKey });
}

/**
 * Opens the right screen when a notification is tapped, including the one that launched the app, and
 * refreshes the orders when one about an order is tapped or arrives with the app open.
 */
export function useNotificationTaps(ready: boolean) {
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      refreshOrders(data);
      const target = targetOf(data);
      if (target) router.push(target);
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    const received = Notifications.addNotificationReceivedListener(notification => refreshOrders(notification.request.content.data));
    return () => {
      subscription.remove();
      received.remove();
    };
  }, [ready]);
}
