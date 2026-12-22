import { money } from '@/shared/presentations';

/**
 * Cents of a typed amount: 0 when empty, null when it cannot be read for sure.
 * One or two digits after the last separator are cents ("197,50", "197.50"); a
 * comma before three digits separates thousands ("1,000.50").
 */
export function parseCash(text: string): number | null {
  const clean = text.replace(/[$\s]/g, '').replace(/[.,]$/, '');
  if (!clean) return 0;
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)?(?:[.,](\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  return Number((match[1] ?? '0').replace(/,/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** What to say about the cash the customer typed; null until there is an amount and a total. */
export function cashNote(cash: string, totalCents: number | null): { text: string; problem: boolean } | null {
  const cents = parseCash(cash);
  if (cents === null) return { text: 'Escribe un monto como 500 o 197.50', problem: true };
  if (totalCents === null || cents === 0) return null;
  if (cents < totalCents) return { text: `Faltan ${money(totalCents - cents)} para cubrir el total`, problem: true };
  return { text: cents === totalCents ? 'Pagas exacto, sin cambio' : `Tu cambio: ${money(cents - totalCents)}`, problem: false };
}
