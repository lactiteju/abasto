// Throwaway: renders an xlsx to a spreadsheet-like HTML grid and screenshots it.
import ExcelJS from '/home/onix/Projects/Abasto/abasto-web/node_modules/exceljs'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const [file, png] = process.argv.slice(2)
const wb = new ExcelJS.Workbook()
await wb.xlsx.readFile(file)
const ws = wb.worksheets[0]
const cols = ws.columnCount,
  rows = ws.rowCount
const colName = (n: number) => {
  let s = ''
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const argb = (c?: { argb?: string }) =>
  c?.argb ? '#' + c.argb.slice(-6) : undefined

const fmt = (v: any, nf?: string): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') {
    if ('result' in v) return fmt(v.result, nf)
    if ('richText' in v) return v.richText.map((r: any) => r.text).join('')
    if ('text' in v) return String(v.text)
    if (v instanceof Date) return v.toISOString().slice(0, 10)
  }
  if (typeof v !== 'number' || !nf || nf === 'General') return String(v)
  // pick the first section for positive, second for negative, third zero
  const parts = nf.split(';')
  const sec =
    v < 0 && parts[1] ? parts[1] : v === 0 && parts[2] ? parts[2] : parts[0]
  const lit = [...sec.matchAll(/"([^"]*)"/g)].map((m) => m[1])
  const stripped = sec.replace(/"[^"]*"/g, '\u0001').replace(/\\(.)/g, '$1')
  const m = stripped.match(/[#0?][#0?,]*(\.[0#?]+)?/)
  if (!m) return lit.join('') || String(v)
  const dec = m[1] ? m[1].length - 1 : 0
  const pct = stripped.includes('%')
  let n = Math.abs(pct ? v * 100 : v)
  if (v < 0 && parts[1]) n = Math.abs(n)
  let num = n.toFixed(dec)
  if (m[0].includes(',')) {
    const [i, d] = num.split('.')
    num = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '')
  }
  let li = 0
  let res = stripped
    .replace(m[0], '\u0002')
    .replace(/\u0001/g, () => lit[li++] ?? '')
    .replace('\u0002', num)
  if (v < 0 && !parts[1]) res = '-' + res
  return res
}

const merged = new Map<string, { rs: number; cs: number }>(),
  hidden = new Set<string>()
for (const range of Object.keys((ws as any)._merges ?? {})) {
  const mg = (ws as any)._merges[range].model
  merged.set(`${mg.top},${mg.left}`, {
    rs: mg.bottom - mg.top + 1,
    cs: mg.right - mg.left + 1,
  })
  for (let r = mg.top; r <= mg.bottom; r++)
    for (let c = mg.left; c <= mg.right; c++)
      if (r !== mg.top || c !== mg.left) hidden.add(`${r},${c}`)
}
const frozen = (ws.views?.[0] as any)?.ySplit ?? 0
const bd = (b?: any) =>
  b?.style ? `1px solid ${argb(b.color) ?? '#000'}` : undefined

const widths: number[] = []
let total = 40
for (let c = 1; c <= cols; c++) {
  const w = Math.round((ws.getColumn(c).width ?? 8.43) * 7 + 5)
  widths.push(w)
  total += w
}
let totalH = 22
let html = `<colgroup><col style="width:40px">${widths.map((w) => `<col style="width:${w}px">`).join('')}</colgroup><tr><th class="corner"></th>${widths.map((_, i) => `<th class="ch">${colName(i + 1)}</th>`).join('')}</tr>`
for (let r = 1; r <= rows; r++) {
  const row = ws.getRow(r)
  const h = Math.round(((row.height ?? 15) * 96) / 72)
  totalH += h
  html += `<tr style="height:${h}px"><th class="rh${r === frozen ? ' fz' : ''}">${r}</th>`
  for (let c = 1; c <= cols; c++) {
    if (hidden.has(`${r},${c}`)) continue
    const cell = row.getCell(c)
    const mg = merged.get(`${r},${c}`)
    const s: string[] = []
    const f = cell.font ?? {}
    if (f.bold) s.push('font-weight:700')
    if (f.italic) s.push('font-style:italic')
    if (f.size) s.push(`font-size:${Math.round((f.size * 96) / 72)}px`)
    if (argb(f.color as any)) s.push(`color:${argb(f.color as any)}`)
    const fill: any = cell.fill
    if (fill?.type === 'pattern' && fill.fgColor)
      s.push(`background:${argb(fill.fgColor)}`)
    const al = cell.alignment ?? {}
    const isNum =
      typeof cell.value === 'number' ||
      (typeof cell.value === 'object' &&
        cell.value &&
        'result' in (cell.value as any))
    s.push(
      `text-align:${al.horizontal === 'centerContinuous' ? 'center' : (al.horizontal ?? (isNum ? 'right' : 'left'))}`,
    )
    s.push(
      `vertical-align:${al.vertical === 'middle' ? 'middle' : (al.vertical ?? 'bottom')}`,
    )
    if (al.wrapText) s.push('white-space:normal;word-break:break-word')
    else s.push('white-space:nowrap')
    if (al.indent) s.push(`padding-left:${4 + al.indent * 9}px`)
    const b: any = cell.border ?? {}
    for (const [k, side] of [
      ['top', 'top'],
      ['left', 'left'],
      ['bottom', 'bottom'],
      ['right', 'right'],
    ] as const) {
      const x = bd(b[k])
      if (x) s.push(`border-${side}:${x}`)
    }
    const txt = fmt(cell.value, cell.numFmt)
    html += `<td${mg ? ` rowspan="${mg.rs}" colspan="${mg.cs}"` : ''} style="${s.join(';')}">${esc(txt)}</td>`
  }
  html += '</tr>'
}
const page = `<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#fff;font:15px Calibri,Carlito,Arial,sans-serif;color:#000}
table{border-collapse:collapse;table-layout:fixed}
td{border:1px solid #e1e1e1;padding:0 4px;overflow:hidden;text-overflow:clip}
th{background:#f3f3f3;color:#555;font-weight:400;font-size:12px;border:1px solid #d0d0d0;text-align:center;padding:0}
th.ch{height:22px} th.fz{border-bottom:2px solid #217346}
</style><table>${html}</table>`
writeFileSync(png.replace(/\.png$/, '.html'), page)
const W = total + 2,
  H = totalH + 4
const r = spawnSync(
  '/usr/bin/chromium',
  [
    '--headless',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--window-size=${W},${H}`,
    `--screenshot=${png}`,
    'file://' + png.replace(/\.png$/, '.html'),
  ],
  { encoding: 'utf8' },
)
console.log(r.status, W, H, frozen, rows, cols)
