import { cn } from '#/lib/utils/cn'

/** ▲ 12.4 % / ▼ 3.0 %; for a margin the change is in percentage points. */
export function Delta({
  bps,
  points,
}: {
  bps: number | null
  points?: boolean
}) {
  if (bps === null) return null
  if (bps === 0) return <span className="font-[650]">Igual</span>
  const size = Math.abs(bps / 100)
  const text = `${size.toFixed(size < 10 ? 1 : 0)} ${points ? 'pts' : '%'}`
  return (
    <span
      className={cn(
        'font-[650]',
        bps > 0 ? 'text-status-green' : 'text-destructive',
      )}
    >
      <span aria-hidden="true">{bps > 0 ? '▲' : '▼'}</span>
      <span className="sr-only">{bps > 0 ? 'Subió' : 'Bajó'}</span> {text}
    </span>
  )
}
