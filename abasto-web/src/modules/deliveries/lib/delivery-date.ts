/**
 * Next-day delivery rule: an order placed before the owner's cutoff (local
 * time of the warehouse) is delivered tomorrow, a later one the day after.
 * Pure functions over calendar days (YYYY-MM-DD) and "HH:MM" cutoffs; the
 * caller injects the clock.
 */

export const defaultDeliveryCutoff = '20:00'

const cutoffPattern = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/

/** "HH:MM" (or "HH:MM:SS" as Postgres returns it) → "HH:MM"; null when invalid. */
export function normalizeCutoff(value: string): string | null {
  const match = cutoffPattern.exec(value.trim())
  return match ? `${match[1]}:${match[2]}` : null
}

const minutesOf = (cutoff: string) => {
  const normalized = normalizeCutoff(cutoff)
  if (!normalized) throw new Error(`Invalid cutoff: ${cutoff}`)
  const [hours, minutes] = normalized.split(':').map(Number)
  return hours * 60 + minutes
}

type Parts = { date: string; minutes: number }

/** Local calendar date and minutes since midnight of an instant in a time zone. */
function localParts(at: Date, timeZone: string): Parts {
  const parts = new Map(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  )
  return {
    date: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`,
    minutes: Number(parts.get('hour')) * 60 + Number(parts.get('minute')),
  }
}

/** Calendar day `days` after (or before, negative) a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10)
}

/** Delivery day of an order placed at `now`: tomorrow before the cutoff, else the day after. */
export function deliveryDateFor(
  now: Date,
  cutoff: string,
  timeZone: string,
): string {
  const local = localParts(now, timeZone)
  return addDays(local.date, local.minutes < minutesOf(cutoff) ? 1 : 2)
}

/** Local calendar day of an instant in a time zone. */
export function localDate(now: Date, timeZone: string): string {
  return localParts(now, timeZone).date
}

/**
 * Day Entregas opens on: today while an outing of today is still open (stops
 * to deliver or delivered but not settled) or orders wait for today; else the
 * day a new order is delivered when orders wait for it, the nearest later
 * waiting day, or the latest overdue one. With nothing waiting, the day a new
 * order is delivered, where staff review incoming orders.
 */
export function entregasOpeningDate(input: {
  today: string
  orderDate: string
  hasOpenOutingToday: boolean
  /** Days with open orders still waiting for a rider (to review or ready). */
  waitingDates: ReadonlyArray<string>
}): string {
  const { today, orderDate, waitingDates } = input
  if (input.hasOpenOutingToday || waitingDates.includes(today)) return today
  if (waitingDates.includes(orderDate)) return orderDate
  const sorted = [...waitingDates].sort()
  return sorted.find((date) => date > today) ?? sorted.at(-1) ?? orderDate
}

/** The instant a local calendar date and time happen in a time zone. */
function instantOf(date: string, minutes: number, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const wanted = Date.UTC(year, month - 1, day, 0, minutes)
  let guess = wanted
  // The zone offset depends on the instant; two passes settle it (also across DST).
  for (let pass = 0; pass < 2; pass += 1) {
    const local = localParts(new Date(guess), timeZone)
    const [y, m, d] = local.date.split('-').map(Number)
    const shown = Date.UTC(y, m - 1, d, 0, local.minutes)
    guess += wanted - shown
  }
  return new Date(guess)
}

/** The customer may cancel until the cutoff of the day before the delivery day. */
export function cancelDeadline(
  deliveryDate: string,
  cutoff: string,
  timeZone: string,
): Date {
  return instantOf(addDays(deliveryDate, -1), minutesOf(cutoff), timeZone)
}

export const canCancelDelivery = (
  now: Date,
  deliveryDate: string,
  cutoff: string,
  timeZone: string,
) => now.getTime() < cancelDeadline(deliveryDate, cutoff, timeZone).getTime()
