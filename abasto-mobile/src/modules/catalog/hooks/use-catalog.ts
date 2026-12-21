import { catalogSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';
import type { Product } from '@/shared/products';
import { useWarehouses } from './use-warehouses';

/** `GET catalog?warehouseId=` for the selected warehouse; products without presentations are skipped. */
export function useCatalog() {
  const { isSignedIn } = useSession();
  const { warehouse, isPending: warehousesPending, error: warehousesError } = useWarehouses();
  const query = useQuery({
    queryKey: ['catalog', warehouse?.id],
    queryFn: () => apiRequest('catalog', catalogSchema, { query: { warehouseId: warehouse!.id } }),
    enabled: isSignedIn && !!warehouse,
  });
  const products: Product[] = (query.data ?? []).filter(product => product.presentations.length > 0);
  return {
    products,
    warehouse,
    isPending: warehousesPending || (!!warehouse && query.isPending),
    error: warehousesError ?? query.error,
    refetch: query.refetch,
  };
}
