import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';

const icons = {
  person: { ios: 'person', android: 'person', web: 'person' },
  phone: { ios: 'phone', android: 'call', web: 'call' },
  pin: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  store: { ios: 'storefront', android: 'store', web: 'store' },
  cash: { ios: 'banknote', android: 'payments', web: 'payments' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  selected: { ios: 'largecircle.fill.circle', android: 'radio_button_checked', web: 'radio_button_checked' },
  unselected: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
} as const satisfies Record<string, React.ComponentProps<typeof SymbolView>['name']>;

export type AccountIconName = keyof typeof icons;

export function AccountIcon({ name, size = 20, color = palette.muted }: { name: AccountIconName; size?: number; color?: string }) {
  return <SymbolView name={icons[name]} size={size} tintColor={color} />;
}

/** White block with a title, the same look as the order detail blocks. */
export function AccountSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View className="gap-3 rounded-2xl border border-border-warm bg-white p-4">
      <View className="gap-0.5">
        <Text variant="display" accessibilityRole="header" className="text-[16px] font-bold text-text-carbon">{title}</Text>
        {hint && <Text className="text-[13px] leading-[18px] text-text-muted">{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

/** Icon, small label and its value. */
export function AccountRow({ icon, label, value, children }: { icon: AccountIconName; label: string; value: string; children?: ReactNode }) {
  return (
    <View className="flex-row items-center gap-3">
      <AccountIcon name={icon} />
      <View className="min-w-0 flex-1">
        <Text className="text-[12px] text-text-muted">{label}</Text>
        <Text className="text-[14px] font-semibold leading-5 text-text-carbon">{value}</Text>
      </View>
      {children}
    </View>
  );
}
