import type { RiderFailReason, RiderMarkStopRequest, RiderVisitPointRequest } from '@abasto/store-contracts';
import type { PendingMark } from './outing';

/** A mark made on the phone that the server has not confirmed yet. `markId` makes retries idempotent. */
export type QueuedMark = {
  markId: string;
  targetId: string;
  /** Undo window: not sent before this time (ms). Never part of the request. */
  sendAfter?: number;
  /** Which stop it was, to name it on screen. Missing in marks queued by older builds. */
  stop?: MarkedStop;
} & (
  | { kind: 'stop'; request: RiderMarkStopRequest }
  | { kind: 'point'; request: RiderVisitPointRequest }
);

export type MarkedStop = { number: number; name: string };

export const UNDO_WINDOW_MS = 6_000;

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

export const undoable = (mark: QueuedMark, stop: MarkedStop, now = Date.now()): QueuedMark => ({ ...mark, stop, sendAfter: now + UNDO_WINDOW_MS });

/** Held only inside the window: a clock moved backwards never holds a mark longer than the window. */
export const isHeld = (mark: QueuedMark, now: number) =>
  mark.sendAfter !== undefined && mark.sendAfter > now && mark.sendAfter - now <= UNDO_WINDOW_MS;

const release = ({ sendAfter: _sendAfter, ...mark }: QueuedMark) => mark as QueuedMark;

/** Ends every window (the app is leaving the foreground, or sending begins). */
export const releaseHolds = (queue: readonly QueuedMark[]) => queue.map(release);

export const releaseDue = (queue: readonly QueuedMark[], now: number) => queue.map(mark => (isHeld(mark, now) ? mark : release(mark)));

/** Removes a mark only while it is still held: once sending may have begun there is no undo. */
export const undoMark = (queue: readonly QueuedMark[], markId: string, now: number) =>
  queue.filter(mark => mark.markId !== markId || !isHeld(mark, now));

/** The mark the undo bar talks about: the latest one whose window has not been closed. */
export const latestUndoable = (queue: readonly QueuedMark[]) => [...queue].reverse().find(mark => mark.sendAfter !== undefined) ?? null;

/** Milliseconds until the first window ends; null when no mark has one. */
export function nextRelease(queue: readonly QueuedMark[], now: number): number | null {
  const waits = queue.filter(mark => mark.sendAfter !== undefined).map(mark => (isHeld(mark, now) ? mark.sendAfter! - now : 0));
  return waits.length ? Math.min(...waits) : null;
}

export function undoText(mark: QueuedMark): string {
  const stop = mark.stop ? `Parada ${mark.stop.number}` : 'Parada';
  if (mark.kind === 'point') return `${stop} visitada`;
  return `${stop} ${mark.request.status === 'Entregado' ? 'entregada' : 'no entregada'}`;
}

export const refusedMessage = (mark: QueuedMark, message = 'El almacén no aceptó la marca.') =>
  `${mark.stop ? `Parada ${mark.stop.number} (${mark.stop.name})` : 'Una marca'}: ${message}`;
