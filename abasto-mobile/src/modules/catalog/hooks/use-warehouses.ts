import { warehousesSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';
import { useCartStore } from '@/shared/cart-store';

/** `GET warehouses` plus the selected one (the stored choice, else the first). */
export function useWarehouses() {
  const { isSignedIn } = useSession();
  const storedId = useCartStore(state => state.warehouseId);
  const selectWarehouse = useCartStore(state => state.selectWarehouse);
  const query = useQuery({ queryKey: ['warehouses'], queryFn: () => apiRequest('warehouses', warehousesSchema), enabled: isSignedIn, staleTime: 5 * 60_000 });
  const warehouses = query.data ?? [];
  const warehouse = warehouses.find(item => item.id === storedId) ?? warehouses[0] ?? null;
  // Persist the default so cart actions (keyed by warehouse) always have a target.
  const warehouseId = warehouse?.id;
  useEffect(() => { if (warehouseId && warehouseId !== storedId) selectWarehouse(warehouseId); }, [warehouseId, storedId, selectWarehouse]);
  return { ...query, warehouses, warehouse, selectWarehouse };
}
