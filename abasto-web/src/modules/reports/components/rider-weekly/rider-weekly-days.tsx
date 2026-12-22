import { Segmented } from '#/modules/reports/components/segmented'
import { dayChipLabel } from '#/modules/reports/lib/rider-weekly-week'

type RiderWeeklyDaysProps = {
  days: Array<string>
  /** The day shown; null is the whole week. */
  value: string | null
  /** Days with something sold or lost; the others look quieter. */
  active: ReadonlySet<string>
  onChange: (day: string | null) => void
}

/** "Semana · Lun … Dom": picks the sheet shown below. */
export function RiderWeeklyDays({
  days,
  value,
  active,
  onChange,
}: RiderWeeklyDaysProps) {
  return (
    <Segmented<string | null>
      label="Día del reporte"
      className="justify-self-start"
      value={value}
      onChange={onChange}
      options={[
        { value: null, label: 'Semana' },
        ...days.map((day) => ({
          value: day,
          label: dayChipLabel(day),
          quiet: !active.has(day),
        })),
      ]}
    />
  )
}
