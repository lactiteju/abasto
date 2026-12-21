import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type PushToken = { token: string; platform: 'ios' | 'android' };

/** Push needs a real phone build; Expo web (and simulators) skip it silently. */
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** EAS project id from app.json (`extra.eas.projectId`) or the EAS build config. */
const projectId = (): string | undefined => {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
};

/** `ask`: the OS dialog can still be shown; `blocked`: only the system settings can turn it on. */
export type PushPermission = 'granted' | 'ask' | 'blocked' | 'unsupported';

export async function getPushPermission(): Promise<PushPermission> {
  if (!supported || !Device.isDevice) return 'unsupported';
  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    return canAskAgain ? 'ask' : 'blocked';
  } catch {
    return 'unsupported';
  }
}

/**
 * Gets this device's Expo push token. With `ask` it requests the permission
 * (once; the OS remembers a refusal). Never throws: any failure means "no push".
 */
export async function getPushToken({ ask }: { ask: boolean }): Promise<PushToken | null> {
  if (!supported || !Device.isDevice) return null;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Avisos', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const id = projectId();
    if (!id) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    return { token: data, platform: Platform.OS === 'ios' ? 'ios' : 'android' };
  } catch {
    return null;
  }
}
