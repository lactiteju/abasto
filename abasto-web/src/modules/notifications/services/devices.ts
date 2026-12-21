/** Push devices: which Expo tokens belong to which signed-in user or registration. */
import { and, eq, isNull } from 'drizzle-orm'
import { db } from '#/db'
import { pushDevices } from '#/modules/notifications/db/schema'
import type { PushPlatform } from '#/modules/notifications/db/schema'
import type { StoreCustomer } from '#/modules/store/services/store-access'

/**
 * Attaches a token to the signed-in user. A token that already exists (same
 * phone, other account or the pre-approval registration) moves to this user
 * and is re-enabled.
 */
export async function registerDevice(
  customer: Pick<StoreCustomer, 'userId'>,
  input: { token: string; platform: PushPlatform },
) {
  await db
    .insert(pushDevices)
    .values({
      userId: customer.userId,
      token: input.token,
      platform: input.platform,
    })
    .onConflictDoUpdate({
      target: pushDevices.token,
      set: {
        userId: customer.userId,
        platform: input.platform,
        disabled: false,
        lastSeenAt: new Date(),
      },
    })
}

/** Sign out: the user's token stops receiving pushes (idempotent). */
export async function unregisterDevice(
  customer: Pick<StoreCustomer, 'userId'>,
  token: string,
) {
  await db
    .update(pushDevices)
    .set({ disabled: true, userId: null })
    .where(
      and(
        eq(pushDevices.token, token),
        eq(pushDevices.userId, customer.userId),
      ),
    )
}

/** Keeps the token of a pending registration so its outcome can be pushed. */
export async function attachRegistrationDevice(
  registrationRequestId: string,
  token: string,
  platform: PushPlatform,
) {
  await db
    .insert(pushDevices)
    .values({ registrationRequestId, token, platform })
    .onConflictDoUpdate({
      target: pushDevices.token,
      // A token already owned by a signed-in user is never taken over from
      // this public endpoint.
      set: {
        registrationRequestId,
        platform,
        disabled: false,
        lastSeenAt: new Date(),
      },
      setWhere: isNull(pushDevices.userId),
    })
}
