import { catalogSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';
import { useWarehouses } from '@/modules/catalog/hooks/use-warehouses';
import type { Product } from '@/shared/products';

/** `GET buy-again?warehouseId=`: products this customer ordered before, most recent first. */
export function useBuyAgain() {
  const { isSignedIn } = useSession();
  const { warehouse } = useWarehouses();
  const query = useQuery({
    queryKey: ['buy-again', warehouse?.id],
    queryFn: () => apiRequest('buy-again', catalogSchema, { query: { warehouseId: warehouse!.id } }),
    enabled: isSignedIn && !!warehouse,
  });
  const products: Product[] = (query.data ?? []).filter(product => product.presentations.length > 0);
  return { products, isPending: !!warehouse && query.isPending, error: query.error, refetch: query.refetch };
}
