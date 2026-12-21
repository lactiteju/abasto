/** Mirrors `StorePresentation` from the web store (`abasto-web/.../store/services/storefront.ts`). */
export type Availability = 'Disponible' | 'Pocas' | 'Agotado';

export type Presentation = {
  id: string;
  name: string;
  /** Pieces contained in one unit of this presentation (1 for "Pieza"). */
  factor: number;
  priceCents: number;
  isDefault: boolean;
  availability: Availability;
};

/** Mock helper: a product sold by the box (default) or by the piece. */
export function boxAndPiece(boxName: string, factor: number, boxCents: number, pieceCents: number): Presentation[] {
  return [
    { id: 'box', name: boxName, factor, priceCents: boxCents, isDefault: true, availability: 'Disponible' },
    { id: 'piece', name: 'Pieza', factor: 1, priceCents: pieceCents, isDefault: false, availability: 'Disponible' },
  ];
}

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
