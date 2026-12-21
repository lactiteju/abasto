/**
 * Brand colors for props that cannot take a className (icon tints, gradients, switches).
 * Keep in sync with the `--color-*` tokens in `src/global.css`.
 */
export const palette = {
  primary: '#a8173f',
  primaryContainer: '#c81d4e',
  onPrimaryContainer: '#f8e8ee',
  gold: '#f1eaf6',
  maizeDark: '#4a2670',
  secondaryContainer: '#f1eaf6',
  carbon: '#2a1d33',
  muted: '#6f6366',
  stockGreen: '#2f6b5a',
  borderWarm: '#ede3d6',
  surfaceContainerHighest: '#e4d8ca',
  onSurfaceVariant: '#503f45',
  error: '#a3173f',
} as const;
