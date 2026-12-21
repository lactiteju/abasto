/**
 * In-memory sliding-window rate limiter. State lives in the process, so each
 * server instance counts on its own; fine as a coarse abuse brake.
 */
export type RateLimiter = (key: string, now?: number) => boolean

/** Returns `true` when the call is allowed, `false` once `max` hits land in `windowMs`. */
export function createRateLimiter(max: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>()
  return (key, now = Date.now()) => {
    const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return false
    }
    recent.push(now)
    hits.set(key, recent)
    return true
  }
}

/** First hop of `x-forwarded-for`, or a shared fallback key. */
export const clientKey = (request: Request) =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
