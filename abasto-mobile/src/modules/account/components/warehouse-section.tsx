import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { StateMessage } from '@/components/ui/StateMessage';
import { palette } from '@/constants/palette';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import { AccountIcon, AccountRow, AccountSection } from './account-ui';

/** The warehouse the customer buys from; a choice only when there are several. */
export function WarehouseSection() {
  const { warehouses, warehouse, selectWarehouse, isPending, isError, refetch } = useWarehouses();
  const several = warehouses.length > 1;
  return (
    <AccountSection title="Tu almacén" hint={several ? 'Los productos y el carrito son distintos en cada almacén.' : undefined}>
      {!warehouse && (isPending
        ? <StateMessage kind="loading" className="p-0" />
        : isError
          ? <StateMessage kind="error" className="p-0" message="No se pudieron cargar los almacenes." onRetry={() => void refetch()} />
          : <StateMessage kind="empty" className="p-0" message="No hay almacenes disponibles." />)}
      {warehouse && !several && <AccountRow icon="store" label="Compras y recoges en" value={warehouse.name} />}
      {several && (
        <View accessibilityRole="radiogroup" className="gap-2">
          {warehouses.map(item => {
            const checked = item.id === warehouse?.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                aria-checked={checked}
                accessibilityLabel={item.name}
                onPress={() => selectWarehouse(item.id)}
                className={`min-h-12 flex-row items-center gap-3 rounded-xl border px-3 py-2 active:opacity-70 ${checked ? 'border-primary bg-primary-fixed' : 'border-border-warm'}`}>
                <AccountIcon name={checked ? 'selected' : 'unselected'} color={checked ? palette.primary : palette.muted} />
                <Text className="min-w-0 flex-1 text-[14px] font-semibold text-text-carbon">{item.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </AccountSection>
  );
}
