import type { Branch } from '@abasto/store-contracts';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { StateMessage } from '@/components/ui/StateMessage';
import { BranchForm } from '../components/branch-form';
import { BranchHeader } from '../components/branch-header';
import { useBranches } from '../hooks/use-branches';

/** Loads the branch once and keeps the form open with it, even after the list changes. */
function EditBranch({ branchId }: { branchId: string }) {
  const { data, isError, isFetching, isFetchedAfterMount, refetch } = useBranches();
  const [opened, setOpened] = useState<Branch | null>(null);
  const fresh = isFetchedAfterMount || !isFetching;
  const found = data?.find(item => item.id === branchId);
  if (!opened && fresh && found) setOpened(found);
  if (opened) return <BranchForm branch={opened} />;
  return (
    <View className="p-4">
      {!fresh || (!data && !isError)
        ? <StateMessage kind="loading" message="Cargando la sucursal…" />
        : isError
          ? <StateMessage kind="error" message="No se pudo cargar la sucursal." onRetry={() => void refetch()} />
          : <StateMessage kind="empty" message="No encontramos esta sucursal." />}
    </View>
  );
}

export default function BranchPage() {
  const { branchId } = useLocalSearchParams<{ branchId?: string }>();
  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface">
      <View className="mx-auto w-full max-w-[640px] flex-1">
        <BranchHeader title={branchId ? 'Editar sucursal' : 'Nueva sucursal'} />
        {branchId ? <EditBranch key={branchId} branchId={branchId} /> : <BranchForm branch={null} />}
      </View>
    </SafeAreaView>
  );
}
