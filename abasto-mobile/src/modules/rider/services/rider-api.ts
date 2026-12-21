import {
  riderCustomersSchema, riderLoadSchema, riderSaleSchema, riderSalesSchema, riderLocationResultSchema, riderMarkStopResultSchema, riderMeSchema, riderTodaySchema, riderVisitPointResultSchema,
  type RiderCreateSaleRequest, type RiderLocationBatch, type RiderMarkStopRequest, type RiderVisitPointRequest,
} from '@abasto/store-contracts';
import { apiRequest, isUnauthorized } from '@/lib/api/client';

/** `rider/me`: the rider profile, or null when the session is not a rider's (401 → customer app). */
export async function fetchRiderMe() {
  try {
    return await apiRequest('rider/me', riderMeSchema);
  } catch (failure) {
    if (isUnauthorized(failure)) return null;
    throw failure;
  }
}

export const fetchRiderToday = () => apiRequest('rider/today', riderTodaySchema);

export const sendStopMark = (stopId: string, body: RiderMarkStopRequest) =>
  apiRequest(`rider/stops/${encodeURIComponent(stopId)}/mark`, riderMarkStopResultSchema, { method: 'POST', body });

export const sendPointVisit = (pointId: string, body: RiderVisitPointRequest) =>
  apiRequest(`rider/points/${encodeURIComponent(pointId)}/visit`, riderVisitPointResultSchema, { method: 'POST', body });

export const sendLocations = (body: RiderLocationBatch) => apiRequest('rider/location', riderLocationResultSchema, { method: 'POST', body });

export const fetchRiderLoad = () => apiRequest('rider/load', riderLoadSchema);
export const fetchRiderCustomers = (q: string) => apiRequest('rider/customers', riderCustomersSchema, { query: { q } });
export const fetchRiderSales = () => apiRequest('rider/sales', riderSalesSchema);
export const sendSale = (body: RiderCreateSaleRequest) => apiRequest('rider/sales', riderSaleSchema, { method: 'POST', body });
