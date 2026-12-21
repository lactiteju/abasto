import { categoriesSchema, featuredSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';
import { sortByBestSelling, visibleCategories } from '../lib/storefront-order';
import { useCatalog } from './use-catalog';

/**
 * Catalog ready to browse: products by best selling plus the categories to filter by. Both extra
 * requests are optional; if one fails the products still show, unsorted or with generic icons.
 */
export function useStorefront() {
  const { isSignedIn } = useSession();
  const catalog = useCatalog();
  const warehouseId = catalog.warehouse?.id;
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: () => apiRequest('categories', categoriesSchema), enabled: isSignedIn });
  const featuredQuery = useQuery({
    queryKey: ['featured', warehouseId],
    queryFn: () => apiRequest('featured', featuredSchema, { query: { warehouseId: warehouseId! } }),
    enabled: isSignedIn && !!warehouseId,
    staleTime: 5 * 60_000,
  });
  const { products: catalogProducts } = catalog;
  const products = useMemo(() => sortByBestSelling(catalogProducts, featuredQuery.data ?? []), [catalogProducts, featuredQuery.data]);
  const categories = useMemo(() => visibleCategories(categoriesQuery.data ?? [], catalogProducts), [categoriesQuery.data, catalogProducts]);
  return { ...catalog, products, categories };
}
