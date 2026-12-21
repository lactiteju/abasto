/** Money helpers for the rider screens. Amounts are integer cents everywhere. */

const peso = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export const formatMoney = (cents: number) => peso.format(cents / 100);

/** "$1,234.50" or "1234.5" → cents; null when it is not a valid non-negative amount. */
export function parseMoneyToCents(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '');
  if (!/^\d*\.?\d{0,2}$/.test(clean) || clean === '' || clean === '.') return null;
  return Math.round(Number(clean) * 100);
}

/** Text for the cash input from cents ("125" or "125.50"). */
export const centsToInput = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));

/** Change to hand back when the customer pays with `tendered` and the rider keeps `collected`; null when there is none. */
export function changeDue(tenderedCents: number | null, collectedCents: number): number | null {
  if (tenderedCents === null || tenderedCents <= collectedCents) return null;
  return tenderedCents - collectedCents;
}
