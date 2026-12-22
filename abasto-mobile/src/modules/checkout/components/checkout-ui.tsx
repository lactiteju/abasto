import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { palette } from '@/constants/palette';

type IconName = React.ComponentProps<typeof SymbolView>['name'];
const icons = {
  back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }, cart: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' },
  store: { ios: 'storefront', android: 'store', web: 'store' }, pin: { ios: 'mappin', android: 'location_on', web: 'location_on' }, truck: { ios: 'shippingbox', android: 'local_shipping', web: 'local_shipping' }, clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  box: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }, consolidated: { ios: 'shippingbox', android: 'all_inbox', web: 'all_inbox' }, money: { ios: 'banknote', android: 'payments', web: 'payments' }, receipt: { ios: 'receipt', android: 'receipt_long', web: 'receipt_long' },
  check: { ios: 'checkmark', android: 'check', web: 'check' }, shield: { ios: 'checkmark.shield', android: 'verified_user', web: 'verified_user' }, rise: { ios: 'arrow.up.right', android: 'trending_up', web: 'trending_up' },
  info: { ios: 'info.circle', android: 'info', web: 'info' }, bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance' }, terminal: { ios: 'creditcard', android: 'point_of_sale', web: 'point_of_sale' }, lock: { ios: 'lock', android: 'lock', web: 'lock' }, done: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
} as const satisfies Record<string, IconName>;
export type CheckoutIconName = keyof typeof icons;
export function Icon({ name, color = palette.primary, size = 20 }: { name: keyof typeof icons; color?: string; size?: number }) { return <SymbolView name={icons[name]} size={size} tintColor={color} />; }
export function Heading({ icon, children }: { icon: keyof typeof icons; children: string }) { return <SectionHeading title={children} leading={<Icon name={icon} />} variant="display" className="gap-1" />; }
export function Radio({ selected }: { selected: boolean }) { return <View className={`h-5 w-5 items-center justify-center rounded-full ${selected ? 'bg-primary' : 'bg-surface-container-highest'}`}><View className={`h-2 w-2 rounded-full ${selected ? 'bg-white' : 'bg-surface'}`} /></View>; }
