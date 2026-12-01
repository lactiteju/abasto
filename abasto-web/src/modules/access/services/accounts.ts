/**
 * Account operations shared by staff and store customers: reset password,
 * deactivate and delete. Callers authorize and hash outside transactions.
 */
import { and, eq } from 'drizzle-orm'
import { db } from '#/db'
import { account, session, user } from '#/db/auth-schema'
import { isForeignKeyViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'

/** Sets a new password and signs the user out everywhere. */
export async function resetAccountPassword(
  userId: string,
  passwordHash: string,
) {
  await db.transaction(async (tx) => {
    await tx
      .update(account)
      .set({ password: passwordHash })
      .where(
        and(eq(account.userId, userId), eq(account.providerId, 'credential')),
      )
    await tx.delete(session).where(eq(session.userId, userId))
  })
}

/** Deactivating blocks sign-in and revokes sessions; reactivating undoes it. */
export async function setAccountDisabled(userId: string, disabled: boolean) {
  await db.transaction(async (tx) => {
    await tx.update(user).set({ disabled }).where(eq(user.id, userId))
    if (disabled) await tx.delete(session).where(eq(session.userId, userId))
  })
}

export const accountHasHistoryMessage =
  'Esta cuenta tiene historial (movimientos, ventas o caja) y no se puede eliminar. Desactívala en su lugar.'

/**
 * Deletes the account unless any row references it (the append-only history
 * points at users by foreign key). `beforeDelete` runs in the same
 * transaction, e.g. to unlink a customer.
 */
export async function deleteAccount(
  userId: string,
  beforeDelete?: (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  ) => Promise<void>,
) {
  try {
    await db.transaction(async (tx) => {
      await beforeDelete?.(tx)
      await tx.delete(user).where(eq(user.id, userId))
    })
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new AppError('conflict', accountHasHistoryMessage)
    }
    throw error
  }
}
