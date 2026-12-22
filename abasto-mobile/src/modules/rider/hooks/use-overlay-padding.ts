import { useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { mapPadding } from '../lib/map-padding';

/** Measures the screen, header and sheet and turns them into the map camera padding. */
export function useOverlayPadding() {
  const [size, setSize] = useState({ width: 0, height: 0, header: 0, sheet: 0 });
  const update = (next: Partial<typeof size>) => setSize(current => {
    const merged = { ...current, ...next };
    return Object.keys(next).every(key => current[key as keyof typeof size] === merged[key as keyof typeof size]) ? current : merged;
  });
  const { width, height, header, sheet } = size;
  const padding = useMemo(() => (height && header && sheet ? mapPadding({ width, height }, header, sheet) : null), [width, height, header, sheet]);
  return {
    padding,
    onScreenLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => update({ width: Math.round(layout.width), height: Math.round(layout.height) }),
    onHeaderLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => update({ header: Math.round(layout.height) }),
    onSheetLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => update({ sheet: Math.round(layout.height) }),
  };
}
