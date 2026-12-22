import { MapPinIcon } from 'lucide-react'

/** Rider name of a row; a toggle when the outing is on the map. */
export function OutingSelect({
  riderName,
  selected,
  onSelect,
}: {
  riderName: string
  selected: boolean
  /** Absent when the outing is not on the map. */
  onSelect?: () => void
}) {
  if (!onSelect) {
    return <strong className="text-[#5f4a51]">{riderName}</strong>
  }
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Ver a ${riderName} en el mapa`}
      onClick={onSelect}
      className="flex items-center gap-1 rounded-md text-left font-bold text-[#5f4a51] outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:text-[#5b2a86]"
    >
      {riderName}
      <MapPinIcon size={14} aria-hidden="true" />
    </button>
  )
}
