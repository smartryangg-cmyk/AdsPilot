// Exportação da grade: CSV e .xlsx de verdade, sem dependência (zip sem compressão).

// valor de célula como texto, para busca, cópia e exportação
export function cellText(col, row) {
  const v = col.value ? col.value(row) : row[col.id]
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return v.map((i) => (i && typeof i === 'object' ? [i.id, i.name].filter(Boolean).join(' | ') : String(i))).join('\n')
  if (col.type === 'bool') return v ? 'Sim' : 'Não'
  if (col.type === 'date') { const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('pt-BR') }
  return String(v)
}

// número para exportar (dinheiro sai em unidade, não em centavos); null = não é número
export function cellNumber(col, row) {
  if (col.type !== 'number' && col.type !== 'money') return null
  const v = col.value ? col.value(row) : row[col.id]
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (Number.isNaN(n)) return null
  return col.type === 'money' ? n / 100 : n
}

export function toCSV(columns, rows) {
  const esc = (s) => `"${String(s).replace(/"/g, '""')}"`
  const lines = [columns.map((c) => esc(c.title)).join(';')]
  for (const r of rows) {
    lines.push(columns.map((c) => {
      const n = cellNumber(c, r)
      if (n !== null) return String(n).replace('.', ',')
      const t = cellText(c, r)
      // IDs longos: ="123" impede a planilha de virar notação científica
      return c.type === 'id' && /^\d{12,}$/.test(t) ? `="${t}"` : esc(t)
    }).join(';'))
  }
  return '﻿' + lines.join('\r\n')
}

// ---------- xlsx ----------
const enc = new TextEncoder()
const xml = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')

let crcTable
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0 }
  }
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zipStore(files) {
  const parts = []
  const central = []
  let offset = 0
  for (const { name, text } of files) {
    const nameB = enc.encode(name)
    const data = enc.encode(text)
    const crc = crc32(data)
    const head = new DataView(new ArrayBuffer(30))
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true)
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, nameB.length, true)
    parts.push(new Uint8Array(head.buffer), nameB, data)
    const cen = new DataView(new ArrayBuffer(46))
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true)
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true); cen.setUint16(28, nameB.length, true); cen.setUint32(42, offset, true)
    central.push(new Uint8Array(cen.buffer), nameB)
    offset += 30 + nameB.length + data.length
  }
  const cenSize = central.reduce((n, p) => n + p.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cenSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of all) { out.set(p, o); o += p.length }
  return out
}

const colName = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s }

export function sheetXml(columns, rows) {
  const cell = (ref, v, isNum, style) => isNum
    ? `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${v}</v></c>`
    : `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`
  const out = [`<row r="1">${columns.map((c, i) => cell(`${colName(i)}1`, c.title, false, 1)).join('')}</row>`]
  rows.forEach((r, ri) => {
    out.push(`<row r="${ri + 2}">${columns.map((c, i) => {
      const n = cellNumber(c, r)
      return n !== null ? cell(`${colName(i)}${ri + 2}`, n, true, c.type === 'money' ? 2 : 0) : cell(`${colName(i)}${ri + 2}`, cellText(c, r), false)
    }).join('')}</row>`)
  })
  const widths = columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(8, Math.round((c.width || 140) / 7))}" customWidth="1"/>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${out.join('')}</sheetData></worksheet>`
}

export function toXLSX(columns, rows, sheetName = 'Dados') {
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  return zipStore([
    { name: '[Content_Types].xml', text: `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', text: `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', text: `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', text: `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', text: sheetXml(columns, rows) },
  ])
}

export function download(filename, data, mime) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: mime }))
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export function exportRows(name, format, columns, rows) {
  const stamp = new Date().toLocaleDateString('sv')
  if (format === 'xlsx') download(`${name}-${stamp}.xlsx`, toXLSX(columns, rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  else download(`${name}-${stamp}.csv`, toCSV(columns, rows), 'text/csv;charset=utf-8')
}
