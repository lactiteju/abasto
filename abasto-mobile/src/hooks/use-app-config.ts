import { appConfigSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';

const noFeatures = { delivery: false, selfRegistration: false, incidents: false, riderApp: false };

/** Public `GET config`: feature flags. Everything stays off until the server says otherwise. */
export function useAppConfig() {
  const query = useQuery({ queryKey: ['config'], queryFn: () => apiRequest('config', appConfigSchema), staleTime: 5 * 60_000 });
  return { ...query, features: query.data?.features ?? noFeatures };
}
