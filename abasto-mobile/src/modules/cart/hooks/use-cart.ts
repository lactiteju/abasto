import { cartPreviewSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest } from '@/lib/api/client';
import { useCatalog } from '@/modules/catalog/hooks/use-catalog';
import { useCartLines, useCartStore } from '@/shared/cart-store';
import { findPresentation } from '@/shared/products';

/**
 * Cart lines of the selected warehouse joined with catalog data, plus the server's
 * totals (`POST cart/preview`). Lines whose presentation is no longer sold are dropped.
 */
export function useCart() {
  const { products, warehouse, isPending: catalogPending, error: catalogError, refetch } = useCatalog();
  const stored = useCartLines();
  const remove = useCartStore(state => state.remove);

  const lines = stored.flatMap(line => {
    const found = findPresentation(products, line.presentationId);
    return found ? [{ ...line, ...found }] : [];
  });
  const catalogReady = !catalogPending && !catalogError;
  useEffect(() => {
    if (!catalogReady) return;
    for (const line of stored) if (!findPresentation(products, line.presentationId)) remove(line.presentationId);
  }, [catalogReady, products, stored, remove]);

  const request = { warehouseId: warehouse?.id ?? '', lines: lines.map(({ presentationId, quantity }) => ({ presentationId, quantity })) };
  const preview = useQuery({
    queryKey: ['cart-preview', request],
    queryFn: () => apiRequest('cart/preview', cartPreviewSchema, { method: 'POST', body: request }),
    enabled: catalogReady && !!warehouse && lines.length > 0,
    placeholderData: previous => previous,
  });
  const previewLine = (presentationId: string) => preview.data?.lines.find(line => line.presentationId === presentationId);
  /** A line the server cannot price (sold out, unavailable) blocks checkout. */
  const hasUnavailable = lines.some(line => preview.data && previewLine(line.presentationId)?.lineTotalCents == null);
  const totalCents = lines.length === 0 ? 0 : preview.data?.totalCents ?? null;

  return {
    warehouse,
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    totalCents,
    previewLine,
    hasUnavailable,
    isPending: catalogPending,
    error: catalogError ?? (preview.isError && !preview.data ? preview.error : null),
    isPricing: preview.isFetching,
    refetch: () => { void refetch(); void preview.refetch(); },
    request,
  };
}
