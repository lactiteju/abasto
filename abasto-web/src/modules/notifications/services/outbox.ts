/**
 * Push outbox: events are written inside the business transaction (so a
 * rollback leaves no notification) and delivered after commit. Sending never
 * throws into the caller: a failure leaves the row to be retried.
 */
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { db } from '#/db'
import { getPushSender, isExpoPushToken } from '#/lib/push/expo-push'
import type { PushMessage, PushSender } from '#/lib/push/expo-push'
import { pushDevices, pushOutbox } from '#/modules/notifications/db/schema'

type Executor = Pick<typeof db, 'insert'>

export type PushEvent = {
  kind: string
  /** One event per key: repeats are ignored. */
  dedupeKey: string
  recipient: { userId: string } | { registrationRequestId: string }
  title: string
  body: string
  data: Record<string, string>
}

export const maxPushAttempts = 5

/** Queues a notification in the caller's transaction (no-op when already queued). */
export async function enqueuePush(tx: Executor, event: PushEvent) {
  await tx
    .insert(pushOutbox)
    .values({
      kind: event.kind,
      dedupeKey: event.dedupeKey,
      userId: 'userId' in event.recipient ? event.recipient.userId : null,
      registrationRequestId:
        'registrationRequestId' in event.recipient
          ? event.recipient.registrationRequestId
          : null,
      title: event.title,
      body: event.body,
      data: event.data,
    })
    .onConflictDoNothing({ target: pushOutbox.dedupeKey })
}

async function tokensOf(row: typeof pushOutbox.$inferSelect) {
  const owner = row.userId
    ? eq(pushDevices.userId, row.userId)
    : eq(pushDevices.registrationRequestId, row.registrationRequestId!)
  const devices = await db
    .select({ token: pushDevices.token })
    .from(pushDevices)
    .where(and(owner, eq(pushDevices.disabled, false)))
  return devices.map((d) => d.token).filter(isExpoPushToken)
}

/**
 * Sends the pending notifications (oldest first). Returns how many were
 * delivered to Expo. Rows are claimed with `skip locked`, so concurrent
 * flushes never double-send.
 */
export async function flushPushOutbox(
  sender: PushSender = getPushSender(),
  limit = 50,
): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(pushOutbox)
      .where(
        and(
          isNull(pushOutbox.sentAt),
          isNull(pushOutbox.abandonedAt),
          lt(pushOutbox.attempts, maxPushAttempts),
        ),
      )
      .orderBy(asc(pushOutbox.createdAt))
      .limit(limit)
      .for('update', { skipLocked: true })
    if (!rows.length) return 0

    const messages: Array<PushMessage> = []
    const owners: Array<string> = []
    const noDevice: Array<string> = []
    for (const row of rows) {
      const tokens = await tokensOf(row)
      if (!tokens.length) noDevice.push(row.id)
      for (const to of tokens) {
        messages.push({ to, title: row.title, body: row.body, data: row.data })
        owners.push(row.id)
      }
    }

    let tickets: Array<{ ok: boolean; error?: string }> = []
    let failed = false
    if (messages.length) {
      try {
        tickets = await sender.send(messages)
      } catch (error) {
        failed = true
        console.error('Push send failed', error)
      }
    }

    const deadTokens = messages
      .filter((_, i) => tickets[i]?.error === 'DeviceNotRegistered')
      .map((m) => m.to)
    if (deadTokens.length) {
      await tx
        .update(pushDevices)
        .set({ disabled: true })
        .where(inArray(pushDevices.token, deadTokens))
    }

    const at = new Date()
    if (failed) {
      await tx
        .update(pushOutbox)
        .set({ attempts: sql`${pushOutbox.attempts} + 1` })
        .where(inArray(pushOutbox.id, [...new Set(owners)]))
    } else {
      const delivered = new Set(owners.filter((_, i) => tickets[i]?.ok))
      const retry = new Set(
        owners.filter(
          (id, i) =>
            !delivered.has(id) &&
            tickets[i] &&
            tickets[i].error !== 'DeviceNotRegistered',
        ),
      )
      const sent = [...delivered]
      if (sent.length) {
        await tx
          .update(pushOutbox)
          .set({ sentAt: at, attempts: sql`${pushOutbox.attempts} + 1` })
          .where(inArray(pushOutbox.id, sent))
      }
      if (retry.size) {
        await tx
          .update(pushOutbox)
          .set({ attempts: sql`${pushOutbox.attempts} + 1` })
          .where(inArray(pushOutbox.id, [...retry]))
      }
      // Every device of the rest was dead or disabled: nothing left to try.
      const rest = [...new Set(owners)].filter(
        (id) => !delivered.has(id) && !retry.has(id),
      )
      const abandoned = [...noDevice, ...rest]
      if (abandoned.length) {
        await tx
          .update(pushOutbox)
          .set({ abandonedAt: at })
          .where(inArray(pushOutbox.id, abandoned))
      }
      return sent.length
    }
    return 0
  })
}

/**
 * Fire-and-forget flush for use right after a commit. Never throws and never
 * delays the caller; the scheduler retries anything it misses.
 */
export function flushPushSoon() {
  // Tests flush explicitly so they never race with a background send.
  if (process.env.NODE_ENV === 'test') return
  void flushPushOutbox().catch((error: unknown) => {
    console.error('Push flush failed', error)
  })
}
