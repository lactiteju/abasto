import { meSchema } from '@abasto/store-contracts';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';

/** The signed-in customer (`GET me`). */
export function useMe() {
  const { isSignedIn } = useSession();
  return useQuery({ queryKey: ['me'], queryFn: () => apiRequest('me', meSchema), enabled: isSignedIn });
}
