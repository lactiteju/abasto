import type { Availability, StorePresentation } from '@abasto/store-contracts';

export type { Availability };

/** Sale unit of a product ("Caja", "Pieza"); contract shape from `@abasto/store-contracts`. */
export type Presentation = StorePresentation;

export const money = (cents: number) => '$' + (cents / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const defaultPresentation = (presentations: Presentation[]) => presentations.find(p => p.isDefault) ?? presentations[0];

export const presentationById = (presentations: Presentation[], id: string) => presentations.find(p => p.id === id) ?? defaultPresentation(presentations);

/** Price of a single piece under the given presentation. */
export const pieceCents = (presentation: Presentation) => Math.round(presentation.priceCents / presentation.factor);

export const pieceLabel = (presentation: Presentation) => `${money(pieceCents(presentation))} / pza`;

/** "caja" / "cajas", "cartón" / "cartones", "pieza" / "piezas". */
export function unitName(presentation: Presentation, count = 1) {
  const name = presentation.name.toLowerCase();
  if (count === 1) return name;
  return name.endsWith('n') ? `${name.slice(0, -1)}ones` : `${name}s`;
}
