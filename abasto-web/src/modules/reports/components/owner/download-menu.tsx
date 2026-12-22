import { ChevronDownIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '#/components/ui/button'
import { ClientError } from '#/lib/boundary'
import type { MonthlyExcelKind } from '#/modules/reports/components/monthly/monthly-excel-download'
import type { SupplierExcelKind } from '#/modules/reports/components/owner/supplier-excel-download'
import { ActionButton } from '#/modules/reports/components/report-buttons'
import type { PdfChoice } from '#/modules/reports/lib/pdf-choices'
import { MAX_EXPORT_DAYS } from '#/modules/reports/lib/period'

export type ExcelKind = MonthlyExcelKind | SupplierExcelKind

type DownloadMenuProps = {
  choices: Array<PdfChoice>
  /** Builds and saves the report; rejects with a message to show. */
  onPdf: (choice: PdfChoice) => Promise<void>
  /** Opens the filters of the "Reporte de ventas"; absent when it is not available. */
  onSales?: () => void
  /** Absent when the period on screen has no sales to export. */
  onCsv?: () => void
  /** The Excel files of the period on screen; absent when there is none. */
  excel?: {
    /** "1 al 25 nov 2026": the days the files cover. */
    label: string
    /** "25 nov 2026": the last of those days, when the stock is taken. */
    dayLabel: string
    /** The period is longer than the files allow; downloads are off. */
    tooLong?: boolean
    onDownload: (kind: ExcelKind) => Promise<void>
  }
}

const item =
  'h-auto min-h-10 w-full justify-between gap-3 whitespace-normal rounded-lg px-3 py-2 text-left font-normal text-ink-row'

/** "Descargar PDF": the day, week and month reports, the Excel files of the period on screen and the sales CSV. */
export function DownloadMenu({
  choices,
  onPdf,
  onCsv,
  onSales,
  excel,
}: DownloadMenuProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = ({ target }: PointerEvent) => {
      if (!root.current?.contains(target as Node)) setOpen(false)
    }
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const run = async (id: string, task: () => Promise<void>) => {
    setBusy(id)
    try {
      await task()
      setOpen(false)
    } catch (cause) {
      // A toast outlives the menu, so closing it does not hide the failure.
      toast.error(
        // Only the app's own messages are meant for people; network and
        // library errors fall back to a plain one.
        cause instanceof ClientError
          ? cause.message
          : 'No se pudo generar el reporte. Intenta de nuevo.',
      )
    } finally {
      setBusy(null)
    }
  }

  const download = (choice: PdfChoice) => run(choice.id, () => onPdf(choice))

  return (
    <div ref={root} className="relative">
      <ActionButton
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="reportes-descargas"
        onClick={() => setOpen((value) => !value)}
      >
        Descargar PDF
        <ChevronDownIcon size={16} aria-hidden />
      </ActionButton>
      {open && (
        <ul
          id="reportes-descargas"
          role="menu"
          aria-label="Descargar reporte"
          className="absolute top-[calc(100%+6px)] left-0 z-20 md:right-0 md:left-auto w-[280px] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-white p-1.5 shadow-[0_8px_24px_#2a1c3622]"
        >
          {choices.map((choice, index) => (
            <li
              key={choice.id}
              role="none"
              className={
                index === 3 ? 'mt-1.5 border-t border-border pt-1.5' : undefined
              }
            >
              <Button
                variant="ghost"
                type="button"
                role="menuitem"
                className={item}
                disabled={busy !== null}
                onClick={() => void download(choice)}
              >
                {choice.label}
                <small className="text-xs text-muted-foreground">
                  {busy === choice.id ? 'Generando…' : choice.hint}
                </small>
              </Button>
            </li>
          ))}
          {excel && (
            <li role="none" className="mt-1.5 border-t border-border pt-1.5">
              {(
                [
                  ['daily', 'Venta diaria', excel.label],
                  ['boxes', 'Cajas por producto', excel.label],
                  ['entries', 'Entradas de proveedor', excel.label],
                  ['cost', 'Inventario a costo', `al ${excel.dayLabel}`],
                ] as const
              ).map(([kind, name, when]) => (
                <Button
                  key={kind}
                  variant="ghost"
                  type="button"
                  role="menuitem"
                  className={item}
                  disabled={
                    // The stock is of one day, however long the period.
                    busy !== null || (excel.tooLong && kind !== 'cost')
                  }
                  onClick={() =>
                    void run(`excel-${kind}`, () => excel.onDownload(kind))
                  }
                >
                  {`Excel · ${name} · ${when}`}
                  {busy === `excel-${kind}` && (
                    <small className="text-xs text-muted-foreground">
                      Generando…
                    </small>
                  )}
                </Button>
              ))}
              {excel.tooLong && (
                <p className="px-3 pb-1 text-xs text-muted-foreground">
                  Elige un periodo de hasta {MAX_EXPORT_DAYS} días para
                  descargar en Excel.
                </p>
              )}
            </li>
          )}
          {onSales && (
            <li role="none" className="mt-1.5 border-t border-border pt-1.5">
              <Button
                variant="ghost"
                type="button"
                role="menuitem"
                className={item}
                onClick={() => {
                  setOpen(false)
                  onSales()
                }}
              >
                Ventas
                <small className="text-xs text-muted-foreground">
                  Por producto, con filtros
                </small>
              </Button>
            </li>
          )}
          {onCsv && (
            <li role="none" className="mt-1.5 border-t border-border pt-1.5">
              <Button
                variant="ghost"
                type="button"
                role="menuitem"
                className={item}
                onClick={() => {
                  onCsv()
                  setOpen(false)
                }}
              >
                Exportar ventas CSV
              </Button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
