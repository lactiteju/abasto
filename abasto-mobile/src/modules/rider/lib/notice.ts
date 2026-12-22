export type RefusedMark = { id: string; message: string };

export type Notice = { kind: 'mark'; id: string; message: string } | { kind: 'sale'; message: string } | { kind: 'location' };

/** One notice at a time: refused mark, then refused sale, then location denied. */
export function urgentNotice(refusedMarks: readonly RefusedMark[], refusedSales: readonly string[], locationDenied: boolean): Notice | null {
  const [mark] = refusedMarks;
  if (mark) return { kind: 'mark', ...mark };
  const [sale] = refusedSales;
  if (sale !== undefined) return { kind: 'sale', message: sale };
  return locationDenied ? { kind: 'location' } : null;
}
