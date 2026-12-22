import { money } from '@/shared/presentations';

/** Keeps only what makes an amount: "1,000" and "$1000" read the same. */
export const cleanAmount = (text: string) => text.replace(/[^\d.]/g, '');

/** What to say about the cash the customer typed; null until there is an amount and a total. */
export function cashNote(cash: string, totalCents: number | null): { text: string; short: boolean } | null {
  const cents = Math.round(Number(cash) * 100);
  if (totalCents === null || !(cents > 0)) return null;
  if (cents < totalCents) return { text: `Faltan ${money(totalCents - cents)} para cubrir el total`, short: true };
  return { text: cents === totalCents ? 'Pagas exacto, sin cambio' : `Tu cambio: ${money(cents - totalCents)}`, short: false };
}
