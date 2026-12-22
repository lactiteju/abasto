/// <reference types="jest" />
import { authClient } from '@/lib/auth-client';
import { clearQueryCache } from '@/lib/query-client';
import { clearStoredRole } from '@/modules/rider/hooks/use-rider-role';
import { endRiderSession } from '@/modules/rider/services/end-session';
import { useCartStore } from '@/shared/cart-store';
import { signOut } from './use-session';

jest.mock('@/lib/storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }));
jest.mock('@/lib/auth-client', () => ({ authClient: { signOut: jest.fn() } }));
jest.mock('@/lib/query-client', () => ({ clearQueryCache: jest.fn() }));
jest.mock('@/modules/notifications/hooks/use-push-device', () => ({ unregisterPushDevice: jest.fn() }));
jest.mock('@/modules/rider/hooks/use-rider-role', () => ({ clearStoredRole: jest.fn() }));
jest.mock('@/modules/rider/services/end-session', () => ({ endRiderSession: jest.fn() }));

it('forgets this account on the phone even when the server cannot be reached', async () => {
  jest.mocked(authClient.signOut).mockRejectedValue(new Error('network'));
  useCartStore.setState({ warehouseId: 'w', carts: { w: [{ presentationId: 'p', quantity: 1 }] } });
  await expect(signOut()).rejects.toThrow('network');
  expect(useCartStore.getState().carts).toEqual({});
  expect(endRiderSession).toHaveBeenCalled();
  expect(clearStoredRole).toHaveBeenCalled();
  expect(clearQueryCache).toHaveBeenCalled();
});
