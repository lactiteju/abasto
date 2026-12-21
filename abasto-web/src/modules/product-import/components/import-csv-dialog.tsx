import { useState } from 'react'
import {
  DownloadIcon,
  FileCheckCornerIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react'

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  ErrorNote,
  Field,
  FieldSelect,
  FieldTextarea,
  ImportButton,
  Note,
} from '#/modules/product-import/components/import-fields'
import { ImportPreviewPanel } from '#/modules/product-import/components/import-preview'
import { previewImport } from '#/modules/product-import/lib/csv-validate'
import {
  columnRules,
  downloadText,
  importHeaders,
  importTemplate,
  modeBanners,
  templateFilename,
} from '#/modules/product-import/lib/csv-template'
import {
  defaultBaseUnits,
  defaultHasStockHistory,
  defaultReferenceProducts,
} from '#/modules/product-import/lib/default-context'
import { cn } from '#/lib/utils/cn'

import type { WarehouseName } from '#/shared/demo/types'
import type {
  ImportMode,
  ImportPreview,
  ImportReferenceProduct,
  ImportResult,
} from '#/modules/product-import/lib/import-types'

export type ImportCsvDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Import type selected when the dialog opens; the user can switch it. */
  initialMode?: ImportMode
  /** Import types the user can choose; defaults to all of them. */
  modes?: ReadonlyArray<ImportMode>
  /** Products the file is validated against. Defaults to the shared demo products. */
  products?: ReadonlyArray<ImportReferenceProduct>
  /** Whether a product already has history in a warehouse (stock imports only load new ones). */
  hasStockHistory?: (sku: string, warehouse: WarehouseName) => boolean
  /** Allowed categories for catalog imports. */
  categories?: ReadonlyArray<string>
  /** Warehouse that receives `precio_venta` and `stock_minimo` in catalog imports. */
  warehouseName?: string
  /** Called with the validated rows once the user confirms; the dialog then closes. */
  onApply?: (result: ImportResult) => void
}

/** Fingerprints of files already applied in this session. */
const appliedFingerprints = new Set<string>()

export function ImportCsvDialog({
  open,
  onOpenChange,
  ...props
}: ImportCsvDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <ImportDialogContent onClose={() => onOpenChange(false)} {...props} />
      )}
    </Dialog>
  )
}

type ContentProps = Omit<ImportCsvDialogProps, 'open' | 'onOpenChange'> & {
  onClose: () => void
}

function ImportDialogContent({
  onClose,
  initialMode = 'catalog',
  modes = ['catalog', 'stock'],
  products = defaultReferenceProducts,
  hasStockHistory = defaultHasStockHistory,
  categories = [],
  warehouseName,
  onApply,
}: ContentProps) {
  const [mode, setMode] = useState<ImportMode>(initialMode)
  const [text, setText] = useState('')
  const [filename, setFilename] = useState('Datos pegados.csv')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)

  const reset = () => {
    setPreview(null)
    setError('')
    setAcknowledged(false)
  }

  const readFile = async (file: File | undefined) => {
    if (!file) return
    reset()
    if (file.size > 2e6) {
      setError('Carga un CSV de hasta 2 MB.')
      return
    }
    try {
      setText(await file.text())
      setFilename(file.name)
    } catch {
      setError('No se pudo leer el archivo.')
    }
  }

  const validate = () => {
    try {
      setPreview(
        previewImport(text, mode, {
          products,
          hasStockHistory,
          categories,
          baseUnits: defaultBaseUnits,
          importedFingerprints: appliedFingerprints,
        }),
      )
      setAcknowledged(false)
      setError('')
    } catch (problem) {
      setPreview(null)
      setError(
        problem instanceof Error ? problem.message : 'No se pudo leer el CSV.',
      )
    }
  }

  const blocked =
    !preview || preview.invalidRows > 0 || preview.errors.length > 0

  const apply = () => {
    if (!preview || blocked) return
    // Revalidate on confirm, like the reference, in case the text changed.
    // Catalog rows are created on the server, which rejects repeated SKUs row by
    // row, so a partially failed file must stay importable.
    if (mode !== 'catalog') appliedFingerprints.add(preview.fingerprint)
    const rows = preview.rows
    onApply?.(
      mode === 'catalog'
        ? {
            mode,
            filename,
            fingerprint: preview.fingerprint,
            products: rows.flatMap((row) => (row.product ? [row.product] : [])),
          }
        : {
            mode,
            filename,
            fingerprint: preview.fingerprint,
            entries: rows.flatMap((row) => (row.entry ? [row.entry] : [])),
          },
    )
    onClose()
  }

  const stepIndex = preview ? 1 : 0

  return (
    <DialogContent
      showCloseButton={false}
      maximizeButtonClassName="top-4 right-11"
      className="max-h-[92dvh] w-[calc(100vw-20px)] max-w-[calc(100vw-20px)] gap-[18px] overflow-y-auto rounded-2xl border border-transparent bg-white p-5 text-base sm:max-w-[calc(100vw-20px)] md:w-[min(1080px,calc(100vw-32px))] md:max-w-[1080px] md:gap-5 md:p-[29px]"
    >
      <DialogHeader className="text-left">
        <DialogTitle className="text-[23px] leading-[1.3] font-semibold tracking-[-0.7px] md:text-[25px]">
          Importar CSV
        </DialogTitle>
        <DialogDescription className="text-[13px] leading-[1.7] text-[#9d8c92] md:text-sm">
          Revisa la carga completa antes de agregar productos o existencias
          iniciales.
        </DialogDescription>
      </DialogHeader>
      <div className="mt-2 mb-3.5 flex flex-wrap gap-2.5 text-xs">
        {['1. Cargar archivo', '2. Revisar', '3. Confirmar y registrar'].map(
          (label, index) => (
            <span
              key={label}
              className={cn(
                'rounded-[18px] bg-[#f8f3ee] px-3.5 py-2 text-[#a48b93]',
                index === stepIndex && 'bg-[#ffdf74] font-[650] text-[#401763]',
              )}
            >
              {label}
            </span>
          ),
        )}
      </div>
      <div className="grid gap-[15px] md:grid-cols-2">
        <Field label="Qué vas a importar">
          <FieldSelect
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as ImportMode)
              setText('')
              reset()
            }}
          >
            {modes.includes('catalog') && (
              <option value="catalog">Catálogo · productos nuevos</option>
            )}
            {modes.includes('stock') && (
              <option value="stock">Existencias iniciales por lote</option>
            )}
          </FieldSelect>
        </Field>
        <div className="flex items-end pb-2">
          <ImportButton
            className="max-md:whitespace-normal"
            onClick={() =>
              downloadText(
                importTemplate(mode, categories),
                templateFilename(mode),
              )
            }
          >
            <DownloadIcon size={16} />
            Descargar plantilla con ejemplo
          </ImportButton>
        </div>
      </div>
      <div className="my-[15px] rounded-[9px] border border-[#e7deed] bg-[#f8f2ec] p-[13px] text-xs leading-[1.7] text-[#856972]">
        {modeBanners[mode]}
        {mode === 'catalog' && warehouseName && (
          <strong className="mt-1.5 block text-[#532879]">
            Almacén de destino: {warehouseName}
          </strong>
        )}
      </div>
      <Note className="mt-3 mb-5">
        CSV UTF-8, hasta 1,000 filas y 2 MB. Separador coma o punto y coma. Usa
        punto decimal y fechas AAAA-MM-DD. Conserva los códigos como texto para
        no perder ceros iniciales. La plantilla contiene una fila de ejemplo:
        reemplázala con tus datos.
      </Note>
      <details className="rounded-[9px] border border-[#f2eae0] bg-[#fbf9f6] px-4 py-3.5 text-xs leading-[1.8] text-[#937680]">
        <summary className="cursor-pointer font-semibold text-[#532879]">
          Ver columnas y reglas
        </summary>
        <p className="mt-[9px] [overflow-wrap:anywhere]">
          {importHeaders[mode].join(' · ')}
        </p>
        <p className="mt-[9px] [overflow-wrap:anywhere]">
          {columnRules(mode, categories)}
        </p>
      </details>
      <Field label="Seleccionar archivo CSV">
        <span className="flex min-h-[43px] w-full items-center gap-3 rounded-[8px] border border-[#e8e1e3] bg-white px-3 py-2 text-sm font-normal has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[#d8c0e9]">
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={(event) => {
              void readFile(event.target.files?.[0])
              setPicked(event.target.files?.[0]?.name ?? '')
            }}
            className="sr-only"
          />
          <span className="rounded-md bg-[#f3ebf8] px-3 py-1.5 font-[650] whitespace-nowrap text-[#4d2b6a]">
            Elegir archivo
          </span>
          <span className="min-w-0 truncate text-[#907e84]">
            {picked || 'Ningún archivo elegido'}
          </span>
        </span>
      </Field>
      <Field label="O pega aquí el contenido del CSV">
        <FieldTextarea
          rows={5}
          spellCheck={false}
          value={text}
          placeholder={importHeaders[mode].join(',')}
          className="overflow-auto font-mono text-[11px] whitespace-pre"
          onChange={(event) => {
            setText(event.target.value)
            setFilename('Datos pegados.csv')
            reset()
          }}
        />
      </Field>
      <ImportButton disabled={!text.trim()} onClick={validate}>
        <FileCheckCornerIcon size={17} />
        Validar y ver vista previa
      </ImportButton>
      {error && <ErrorNote>{error}</ErrorNote>}
      {preview && (
        <div className="mt-4 flex flex-col gap-[15px] border-t border-[#e7dfec] pt-2.5">
          <ImportPreviewPanel preview={preview} />
          <label className="flex cursor-pointer items-center gap-[9px] text-[13px] leading-[1.6] text-[#3b4f41]">
            <input
              type="checkbox"
              checked={acknowledged}
              disabled={blocked}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="size-[17px] flex-none accent-[#326447]"
            />
            Revisé las filas y confirmo que son altas o existencias iniciales,
            sin duplicar mercancía ya registrada.
          </label>
          <div>
            <ImportButton
              tone="primary"
              disabled={!acknowledged || blocked}
              onClick={apply}
            >
              <UploadIcon size={17} />
              Importar {preview.rows.length} filas
            </ImportButton>
          </div>
        </div>
      )}
      <DialogClose className="absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:outline-2 focus:outline-offset-2">
        <XIcon className="size-4" />
        <span className="sr-only">Cerrar</span>
      </DialogClose>
    </DialogContent>
  )
}
