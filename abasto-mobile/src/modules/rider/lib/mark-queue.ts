import type { RiderFailReason, RiderMarkStopRequest, RiderVisitPointRequest } from '@abasto/store-contracts';
import type { PendingMark } from './outing';

/** A mark made on the phone that the server has not confirmed yet. `markId` makes retries idempotent. */
export type QueuedMark =
  | { markId: string; kind: 'stop'; targetId: string; request: RiderMarkStopRequest }
  | { markId: string; kind: 'point'; targetId: string; request: RiderVisitPointRequest };

export const makeMarkId = (now = Date.now(), random = Math.random()) => `m-${now.toString(36)}-${random.toString(36).slice(2, 10)}`;

export const deliveredMark = (targetId: string, cashReportedCents: number, now = new Date(), markId = makeMarkId()): QueuedMark => ({
  markId, kind: 'stop', targetId,
  request: { status: 'Entregado', markId, cashReportedCents, markedAt: now.toISOString() },
});

export const failedMark = (targetId: string, reason: RiderFailReason, note: string | null, now = new Date(), markId = makeMarkId()): QueuedMark => ({
  markId, kind: 'stop', targetId,
  request: { status: 'No entregado', markId, reason, note: reason === 'Otro' ? note?.trim() || null : null, markedAt: now.toISOString() },
});

export const visitedMark = (targetId: string, now = new Date(), markId = makeMarkId()): QueuedMark => ({
  markId, kind: 'point', targetId, request: { markId, visitedAt: now.toISOString() },
});

/** What the screen needs from the queue to show marks as already applied. */
export function toPendingMarks(queue: readonly QueuedMark[]): PendingMark[] {
  return queue.map((mark): PendingMark => {
    if (mark.kind === 'point') return { kind: 'point', targetId: mark.targetId };
    const request = mark.request;
    return request.status === 'Entregado'
      ? { kind: 'stop', targetId: mark.targetId, status: 'Entregado', cashReportedCents: request.cashReportedCents ?? 0 }
      : { kind: 'stop', targetId: mark.targetId, status: 'No entregado', reason: request.reason };
  });
}

/** One target never gets two queued marks: a later one replaces the earlier (same server outcome rules apply on replay). */
export function enqueue(queue: readonly QueuedMark[], mark: QueuedMark): QueuedMark[] {
  return [...queue.filter(entry => !(entry.kind === mark.kind && entry.targetId === mark.targetId)), mark];
}

/** Outcome of one send attempt, as the flush loop needs it. */
export type SendOutcome = 'sent' | 'retry' | 'rejected';

/** Transport failures and server hiccups are retried; anything else the server refused will never succeed. */
export function classifyFailure(code: string, status: number): SendOutcome {
  if (code === 'network' || code === 'unauthorized' || status >= 500 || status === 429 || code === 'invalid_response') return 'retry';
  return 'rejected';
}
