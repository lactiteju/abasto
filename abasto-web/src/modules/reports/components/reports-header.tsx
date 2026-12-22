import type { ComponentProps, ReactNode } from 'react'

import { PageHeading } from '#/components/page-heading'
import { ReportViewSwitch } from '#/modules/reports/components/report-view-switch'

type ReportsHeaderProps = {
  view: ComponentProps<typeof ReportViewSwitch>['value']
  onView: ComponentProps<typeof ReportViewSwitch>['onChange']
  /** What the figures below cover. */
  description: string
  /** Downloads, at the right of the title. */
  actions?: ReactNode
  /** Filter row: the time control first, then the selects. */
  children?: ReactNode
  error?: string
}

/** Title, view tabs and filters shared by the three views of /reportes. */
export function ReportsHeader({
  view,
  onView,
  description,
  actions,
  children,
  error,
}: ReportsHeaderProps) {
  return (
    <>
      <PageHeading
        title="Reportes"
        description={description}
        actions={actions}
      />
      <ReportViewSwitch value={view} onChange={onView} />
      {children && (
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
          {children}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mb-5 text-[13px] font-[650] text-destructive"
        >
          {error}
        </p>
      )}
    </>
  )
}

/** The selects of the filter row: two columns on phones. */
export function FilterSelects({ children }: { children: ReactNode }) {
  return (
    // The supplier gets a bit more room for "Todos los proveedores". Each
    // select sits in a `contents` wrapper: a lone one spans both columns.
    <div className="grid grid-cols-[minmax(0,10fr)_minmax(0,11fr)] gap-1.5 md:flex md:flex-wrap md:gap-3 [&>:only-child>button]:col-span-2">
      {children}
    </div>
  )
}
