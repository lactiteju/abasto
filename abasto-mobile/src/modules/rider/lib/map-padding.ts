export type MapPadding = { top: number; bottom: number; left: number; right: number };

const GAP = 24;
const SIDE = 40;
/** Room that must stay free of padding so the camera has somewhere to put the pin. */
const MIN_FREE = 80;

/** Camera padding from the measured header and bottom sheet, clamped to the viewport. */
export function mapPadding(viewport: { width: number; height: number }, header: number, sheet: number): MapPadding {
  const top = header + GAP;
  const bottom = sheet + GAP;
  const scale = Math.min(1, Math.max(0, viewport.height - MIN_FREE) / (top + bottom));
  const side = Math.max(0, Math.min(SIDE, (viewport.width - MIN_FREE) / 2));
  return { top: Math.floor(top * scale), bottom: Math.floor(bottom * scale), left: side, right: side };
}
