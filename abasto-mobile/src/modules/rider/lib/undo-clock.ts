import { isHeld, UNDO_WINDOW_MS, type QueuedMark } from './mark-queue';

/**
 * Times the undo windows with `elapsed` (a clock that never jumps), so moving the
 * phone's clock cannot stretch one. A mark read back after a restart gets at most
 * what the wall clock says is left.
 */
export function createUndoClock(elapsed: () => number = () => performance.now()) {
  const ends = new Map<string, number>();
  return {
    /** The next marks to release and how long until then; null when no window is open. */
    next(queue: readonly QueuedMark[], now: number): { ids: string[]; delay: number } | null {
      const open = queue.filter(mark => mark.sendAfter !== undefined);
      for (const id of ends.keys()) if (!open.some(mark => mark.markId === id)) ends.delete(id);
      for (const mark of open) {
        if (!ends.has(mark.markId)) ends.set(mark.markId, elapsed() + (isHeld(mark, now) ? Math.min(mark.sendAfter! - now, UNDO_WINDOW_MS) : 0));
      }
      if (!open.length) return null;
      const first = Math.min(...ends.values());
      return { ids: open.filter(mark => ends.get(mark.markId)! <= first).map(mark => mark.markId), delay: Math.max(0, first - elapsed()) };
    },
  };
}
