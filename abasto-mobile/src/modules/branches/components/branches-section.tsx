import { maxBranches } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { StateMessage } from '@/components/ui/StateMessage';
import { useBranches } from '../hooks/use-branches';
import { BranchCard } from './branch-card';

/** The customer's branches; several scroll sideways. */
export function BranchesSection() {
  const { data: branches, isError, refetch } = useBranches();
  const single = branches?.length === 1;
  const cards = branches?.map(branch => <BranchCard key={branch.id} branch={branch} wide={single} />);
  return (
    <View className="mt-2 gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="display" accessibilityRole="header" className="text-[16px] font-bold text-text-carbon">Mis sucursales</Text>
        {!!branches && branches.length > 1 && <Text className="text-[12px] text-text-muted">{branches.length} registradas</Text>}
      </View>
      {!branches && (isError
        ? <StateMessage kind="error" message="No se pudieron cargar tus sucursales." onRetry={() => void refetch()} />
        : <StateMessage kind="loading" message="Cargando tus sucursales…" />)}
      {branches?.length === 0 && <StateMessage kind="empty" message="Aún no tienes sucursales. Agrega la primera." />}
      {single ? cards : !!branches?.length && <ScrollView horizontal showsHorizontalScrollIndicator={false}><View className="flex-row gap-3">{cards}</View></ScrollView>}
      {branches && branches.length < maxBranches && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar sucursal"
          onPress={() => router.push('/sucursal')}
          className="h-12 items-center justify-center rounded-full bg-primary active:opacity-80">
          <Text className="text-[15px] font-bold text-white">Agregar sucursal</Text>
        </Pressable>
      )}
      {branches && branches.length >= maxBranches && <Text className="text-[12px] text-text-muted">Llegaste al máximo de {maxBranches} sucursales.</Text>}
    </View>
  );
}
