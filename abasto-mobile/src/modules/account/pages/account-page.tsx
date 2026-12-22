import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';
import { StorefrontHeader } from '@/components/storefront-header';
import { BrandText as Text } from '@/components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { useAppConfig } from '@/hooks/use-app-config';
import { OrdersBottomNav } from '@/modules/orders/components/orders-chrome';
import { AccountRow, AccountSection } from '../components/account-ui';
import { BranchesSection } from '@/modules/branches/components/branches-section';
import { NotificationsSection } from '../components/notifications-section';
import { ProfileCard } from '../components/profile-card';
import { SignOut } from '../components/sign-out';
import { WarehouseSection } from '../components/warehouse-section';

const version = Constants.expoConfig?.version;

export default function AccountPage() {
  const { features } = useAppConfig();
  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface">
      <View className="mx-auto w-full max-w-[640px] flex-1">
        <StorefrontHeader section="Mi cuenta" />
        <ScrollView showsVerticalScrollIndicator={false}>
          <View className="gap-3 p-4">
            <ProfileCard />
            <BranchesSection />
            <WarehouseSection />
            <AccountSection title="Forma de pago">
              <AccountRow icon="cash" label={features.delivery ? 'Al recoger o al recibir tu pedido' : 'Al recoger tu pedido'} value="Efectivo" />
            </AccountSection>
            <NotificationsSection />
            <View className="mt-3 gap-3">
              <SignOut />
              {version && <Text className="text-center text-[12px] text-text-muted">Versión {version}</Text>}
            </View>
          </View>
        </ScrollView>
        <OrdersBottomNav current="Cuenta" />
      </View>
    </SafeAreaView>
  );
}
