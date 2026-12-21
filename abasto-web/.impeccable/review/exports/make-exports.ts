// Throwaway: builds the three "Resultados del mes" exports from the LOCAL docker DB.
process.env.DATABASE_URL = 'postgresql://abasto:abasto@127.0.0.1:55450/abasto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = import.meta.dir
const src = '../../../src/modules/reports'
const { getMonthlyResults } = await import(`${src}/services/monthly-results`)
const { buildDailySalesXlsx, buildBoxesXlsx } = await import(
  `${src}/lib/monthly-results-xlsx`
)
const { downloadMonthlyResultsPdf } = await import(
  `${src}/lib/monthly-results-pdf`
)
const { jsPDF } = await import('jspdf')

const owner = {
  userId: '153d4f11-e1a1-4559-ac80-43fd7d21410b',
  role: 'owner',
  assignments: new Map(),
}
const load = await getMonthlyResults(owner as never, { month: '2026-11' })
if (!load.data) throw new Error(load.error ?? 'no data')
const meta = {
  business: 'Distribuidora de Lácteos',
  scope: 'Todo el negocio · 4 almacenes',
  generatedAt: '19 nov 2026, 10:30',
  generatedBy: 'Dueño Abasto',
}
writeFileSync(
  join(out, 'ventas-diarias-2026-11.xlsx'),
  Buffer.from(await buildDailySalesXlsx(load.data, meta)),
)
writeFileSync(
  join(out, 'cajas-por-producto-2026-11.xlsx'),
  Buffer.from(await buildBoxesXlsx(load.data, meta)),
)
// downloadMonthlyResultsPdf ends in doc.save(); redirect it to a file.
;(jsPDF.prototype as any).save = function () {
  writeFileSync(
    join(out, 'resultados-2026-11.pdf'),
    Buffer.from(this.output('arraybuffer')),
  )
}
await downloadMonthlyResultsPdf(load.data, meta)
console.log('ok')
process.exit(0)
