import { deliveryQuoteSchema, type DeliveryQuoteRequest } from '@abasto/store-contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';

/** `POST delivery/quote`: distance and fixed fee of the ring that reaches a point, or out of range. */
export function useDeliveryQuote() {
  return useMutation({
    mutationFn: (request: DeliveryQuoteRequest) => apiRequest('delivery/quote', deliveryQuoteSchema, { method: 'POST', body: request }),
  });
}
