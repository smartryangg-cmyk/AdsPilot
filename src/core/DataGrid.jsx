// Grade de dados do AdsPilot: busca, filtros, ordenação, colunas, seleção, intervalo,
// menu de contexto, cópia, exportação e coluna de progresso. Requisitos em docs/specs/grade.md.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cellText, exportRows } from './exportData.js'
import { FAILED, STATUS, STATUS_LABEL } from './runner.js'
import './grid.css'

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const PROGRESS = '__progress'
const STATUS_TONE = { QUEUED: 'mute', RUNNING: 'info', RETRY: 'warn', SUCCESS: 'ok', FINISHED: 'ok', ERROR: 'bad', TIMEOUT: 'bad', STOPPED: 'warn' }

function loadLayout(key) {
  try { return JSON.parse(localStorage.getItem(`adspilot.grid.${key}`) || 'null') } catch { return null }
}
function saveLayout(key, layout) {
  try { localStorage.setItem(`adspilot.grid.${key}`, JSON.stringify(layout)) } catch { /* sem armazenamento */ }
}
const defaultLayout = (columns) => ({
  order: columns.map((c) => c.id),
  hidden: columns.filter((c) => c.hidden).map((c) => c.id),
  pinned: columns.filter((c) => c.pinned).map((c) => c.id),
  widths: {},
})

export function compareValues(col, a, b) {
  const va = col.value ? col.value(a) : a[col.id]
  const vb = col.value ? col.value(b) : b[col.id]
  const ea = va === null || va === undefined || va === ''
  const eb = vb === null || vb === undefined || vb === ''
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1 // vazios sempre por último
  switch (col.type) {
    case 'number': case 'money': return Number(va) - Number(vb)
    case 'date': return new Date(va) - new Date(vb)
    case 'bool': return Number(!!va) - Number(!!vb)
    case 'list': return (va.length || 0) - (vb.length || 0)
    case 'id': {
      // IDs longos nunca viram Number: compara por tamanho e depois texto
      const sa = String(va); const sb = String(vb)
      if (/^\d+$/.test(sa) && /^\d+$/.test(sb)) return sa.length - sb.length || (sa < sb ? -1 : sa > sb ? 1 : 0)
      return sa.localeCompare(sb, 'pt-BR', { numeric: true })
    }
    default: return String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' })
  }
}

function filterKind(col) {
  if (col.filter === false) return null
  if (col.filter) return col.filter
  return { number: 'number', money: 'number', date: 'date', status: 'select', bool: 'select' }[col.type] || 'text'
}

function passesColumnFilter(col, row, f) {
  if (!f) return true
  const kind = filterKind(col)
  if (kind === 'select') return !f.values?.length || f.values.includes(cellText(col, row))
  if (kind === 'number') {
    const raw = col.value ? col.value(row) : row[col.id]
    if (raw === null || raw === undefined || raw === '') return f.min === '' && f.max === ''
    const n = col.type === 'money' ? Number(raw) / 100 : Number(raw)
    return (f.min === '' || f.min === undefined || n >= Number(f.min)) && (f.max === '' || f.max === undefined || n <= Number(f.max))
  }
  if (kind === 'date') {
    const raw = col.value ? col.value(row) : row[col.id]
    if (!raw) return !f.from && !f.to
    const t = new Date(raw).getTime()
    return (!f.from || t >= new Date(f.from).getTime()) && (!f.to || t <= new Date(f.to).getTime() + 86399999)
  }
  return !f.text || norm(cellText(col, row)).includes(norm(f.text))
}
const filterActive = (f) => !!f && (!!f.text || !!f.values?.length || (f.min !== undefined && f.min !== '') || (f.max !== undefined && f.max !== '') || !!f.from || !!f.to)

function renderCell(col, row) {
  if (col.render) return col.render(row)
  const v = col.value ? col.value(row) : row[col.id]
  if (v === null || v === undefined || v === '') return <span className="g-empty">—</span>
  switch (col.type) {
    case 'id': return <span className="mono">{String(v)}</span>
    case 'number': return Number(v).toLocaleString('pt-BR')
    case 'money': {
      const cur = col.currency?.(row) || 'BRL'
      try { return (Number(v) / 100).toLocaleString('pt-BR', { style: 'currency', currency: cur }) } catch { return `${(Number(v) / 100).toFixed(2)} ${cur}` }
    }
    case 'date': { const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('pt-BR') }
    case 'bool': return v ? 'Sim' : 'Não'
    case 'status': return <span className={`badge ${col.tone?.(row) || 'mute'}`}>{String(v)}</span>
    case 'list': {
      if (!v.length) return <span className="g-empty">—</span>
      const names = v.map((i) => (i && typeof i === 'object' ? i.name || i.id : String(i)))
      return <span title={names.join('\n')}><b>{v.length}</b> · {names.slice(0, 2).join(', ')}{v.length > 2 ? '…' : ''}</span>
    }
    default: return String(v)
  }
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* tenta o modo antigo */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy'); ta.remove(); return ok
  } catch { return false }
}

export default function DataGrid({
  storageKey, columns, rows, rowId, selection, onSelectionChange, progress, onOpenLog,
  filters = [], copyOptions = [], exportName = 'dados', onDeleteRows, loading, error, emptyText = 'Nenhum dado carregado.',
  toolbarStart, toolbarEnd, banner, onNotify = () => {},
}) {
  const [layout, setLayout] = useState(() => ({ ...defaultLayout(columns), ...(loadLayout(storageKey) || {}) }))
  useEffect(() => { saveLayout(storageKey, layout) }, [storageKey, layout])
  const [search, setSearch] = useState('')
  const [general, setGeneral] = useState({}) // filtros gerais da barra
  const [colFilters, setColFilters] = useState({})
  const [sort, setSort] = useState(null) // { id, dir: 1 | -1 }
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(100)
  const [range, setRange] = useState(null) // { r1, c1, r2, c2 } em índices da página / colunas visíveis
  const [menu, setMenu] = useState(null) // { kind: 'ctx' | 'col' | 'export', x, y, col }
  const [showCols, setShowCols] = useState(false)
  const [confirmDel, setConfirmDel] = useState(null)
  const [exporting, setExporting] = useState(false)
  const dragging = useRef(false)
  const lastClicked = useRef(null)
  const rootRef = useRef(null)

  const progressCol = useMemo(() => ({
    id: PROGRESS, title: 'Progresso', type: 'status', width: 230, filter: 'select', system: true,
    value: (row) => { const p = progress?.get(rowId(row)); return p ? STATUS_LABEL[p.status] : '' },
  }), [progress, rowId])

  // colunas visíveis, na ordem do usuário, com as fixadas primeiro
  const cols = useMemo(() => {
    const byId = new Map(columns.map((c) => [c.id, c]))
    const ordered = [...layout.order.filter((id) => byId.has(id)), ...columns.map((c) => c.id).filter((id) => !layout.order.includes(id))]
    const vis = ordered.filter((id) => !layout.hidden.includes(id)).map((id) => byId.get(id))
    const pinned = vis.filter((c) => layout.pinned.includes(c.id))
    return [...pinned, ...vis.filter((c) => !layout.pinned.includes(c.id)), progressCol]
  }, [columns, layout, progressCol])
  const exportCols = useMemo(() => cols.filter((c) => c.id !== PROGRESS || progress?.size), [cols, progress])
  const width = (c) => layout.widths[c.id] || c.width || 150

  const filtered = useMemo(() => {
    const q = search.trim()
    const tokens = q.split(/[\s,;]+/).filter(Boolean)
    const idSearch = tokens.length > 1 && tokens.every((t) => /^(act_)?\d{4,}$/.test(t))
    const nq = norm(q)
    const activeGeneral = filters.filter((f) => general[f.id] !== undefined && general[f.id] !== '')
    const activeCols = [...columns, progressCol].filter((c) => filterActive(colFilters[c.id]))
    const out = rows.filter((row) => {
      for (const f of activeGeneral) if (!f.test(row, general[f.id])) return false
      for (const c of activeCols) if (!passesColumnFilter(c, row, colFilters[c.id])) return false
      if (!q) return true
      if (idSearch) { const id = String(rowId(row)); return tokens.some((t) => id === t || id === `act_${t}` || `act_${id}` === t) }
      return cols.some((c) => norm(cellText(c, row)).includes(nq))
    })
    if (sort) {
      const col = [...columns, progressCol].find((c) => c.id === sort.id)
      if (col) out.sort((a, b) => compareValues(col, a, b) * sort.dir)
    }
    return out
  }, [rows, search, general, colFilters, sort, filters, columns, cols, progressCol, rowId])

  const hasFilter = !!search.trim() || Object.values(general).some((v) => v !== undefined && v !== '') || Object.values(colFilters).some(filterActive)
  const clearFilters = () => { setSearch(''); setGeneral({}); setColFilters({}) } // mantém a ordenação

  // linha marcada que deixa de casar com o filtro é desmarcada; limpar o filtro não remarca
  useEffect(() => {
    if (!selection.size) return
    const visible = new Set(filtered.map(rowId))
    let changed = false
    const next = new Set()
    for (const id of selection) visible.has(id) ? next.add(id) : (changed = true)
    if (changed) onSelectionChange(next)
  }, [filtered]) // eslint-disable-line react-hooks/exhaustive-deps

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const curPage = Math.min(page, pages - 1)
  const pageRows = useMemo(() => filtered.slice(curPage * pageSize, (curPage + 1) * pageSize), [filtered, curPage, pageSize])
  useEffect(() => { setRange(null) }, [curPage, pageSize, filtered.length, cols.length])

  const selectedRows = useMemo(() => filtered.filter((r) => selection.has(rowId(r))), [filtered, selection, rowId])
  const allSelected = filtered.length > 0 && selectedRows.length === filtered.length
  const rangeBox = range && { r1: Math.min(range.r1, range.r2), r2: Math.max(range.r1, range.r2), c1: Math.min(range.c1, range.c2), c2: Math.max(range.c1, range.c2) }
  const rangeRows = rangeBox ? pageRows.slice(rangeBox.r1, rangeBox.r2 + 1) : []

  const toggleRow = (row, index, shift) => {
    const id = rowId(row)
    const next = new Set(selection)
    if (shift && lastClicked.current !== null) {
      const [a, b] = [Math.min(lastClicked.current, index), Math.max(lastClicked.current, index)]
      for (let i = a; i <= b; i++) next.add(rowId(pageRows[i]))
    } else next.has(id) ? next.delete(id) : next.add(id)
    lastClicked.current = index
    onSelectionChange(next)
  }
  const toggleAll = () => onSelectionChange(allSelected ? new Set() : new Set(filtered.map(rowId)))

  const cycleSort = (col) => {
    setSort((s) => (s?.id !== col.id ? { id: col.id, dir: 1 } : s.dir === 1 ? { id: col.id, dir: -1 } : null))
  }

  // ----- cópia -----
  const notifyCopy = async (text, what) => onNotify((await copyText(text)) ? `${what} copiado(s)` : 'Não foi possível copiar', undefined)
  const rangeTSV = useCallback(() => {
    if (!rangeBox) return ''
    const cs = cols.slice(rangeBox.c1, rangeBox.c2 + 1)
    return rangeRows.map((r) => cs.map((c) => cellText(c, r).replace(/[\t\n]+/g, ' ')).join('\t')).join('\n')
  }, [rangeBox, rangeRows, cols])
  const onKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && rangeBox && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !String(getSelection?.() || '')) {
      e.preventDefault()
      notifyCopy(rangeTSV(), `${rangeRows.length} linha(s)`)
    }
    if (e.key === 'Escape') { setMenu(null); setRange(null) }
  }

  // ----- intervalo por arrasto -----
  const cellDown = (e, r, c) => {
    if (e.button !== 0 || e.target.closest('a,button,input,label')) return
    dragging.current = true
    setRange(e.shiftKey && range ? { ...range, r2: r, c2: c } : { r1: r, c1: c, r2: r, c2: c })
    rootRef.current?.focus({ preventScroll: true })
  }
  const cellEnter = (r, c) => { if (dragging.current) setRange((g) => (g ? { ...g, r2: r, c2: c } : g)) }
  useEffect(() => {
    const up = () => { dragging.current = false }
    const close = (e) => { if (!e.target.closest?.('.g-menu')) setMenu(null) }
    addEventListener('mouseup', up); addEventListener('mousedown', close)
    return () => { removeEventListener('mouseup', up); removeEventListener('mousedown', close) }
  }, [])

  const showMenu = (kind, cx, cy, extra = {}) => {
    const x = Math.min(cx, innerWidth - 270)
    const y = Math.min(cy, innerHeight - 380)
    setMenu({ kind, x: Math.max(8, x), y: Math.max(8, y), ...extra })
  }
  const openMenu = (kind, e, extra) => { e.preventDefault(); e.stopPropagation(); showMenu(kind, e.clientX, e.clientY, extra) }

  const doExport = async (format, onlySelected) => {
    const list = onlySelected ? selectedRows : filtered
    if (!list.length) return onNotify(onlySelected ? 'Nenhuma linha selecionada para exportar' : 'A tabela não tem linhas para exportar', 'bad')
    setExporting(true); setMenu(null)
    await new Promise((r) => setTimeout(r, 30))
    try { exportRows(exportName, format, exportCols, list); onNotify(`${list.length} linha(s) exportada(s)`) }
    catch (err) { onNotify(`Falha ao exportar: ${err.message}`, 'bad') }
    setExporting(false)
  }

  const setLay = (patch) => setLayout((l) => ({ ...l, ...patch }))
  const toggleIn = (key, id) => setLay({ [key]: layout[key].includes(id) ? layout[key].filter((x) => x !== id) : [...layout[key], id] })
  const startResize = (e, col) => {
    e.preventDefault(); e.stopPropagation()
    const x0 = e.clientX; const w0 = width(col)
    const move = (ev) => setLayout((l) => ({ ...l, widths: { ...l.widths, [col.id]: Math.max(60, w0 + ev.clientX - x0) } }))
    const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up) }
    addEventListener('mousemove', move); addEventListener('mouseup', up)
  }

  // offsets das colunas fixas
  const numW = 28 + String(Math.max(rows.length, 1)).length * 9
  const pinLeft = useMemo(() => {
    const map = {}
    let left = 36 + numW
    for (const c of cols) if (layout.pinned.includes(c.id)) { map[c.id] = left; left += layout.widths[c.id] || c.width || 150 }
    return map
  }, [cols, layout, numW])

  const copyMenuItems = [{ id: 'id', title: 'ID', get: (r) => rowId(r) }, ...copyOptions]
  const copyOption = (opt) => {
    const parts = selectedRows.map((r) => opt.get(r)).flat().filter((v) => v !== null && v !== undefined && v !== '')
    setMenu(null)
    if (!parts.length) return onNotify('Nada para copiar nas linhas selecionadas', 'bad')
    notifyCopy(parts.join('\n'), `${parts.length} item(ns)`)
  }

  const emptyState = loading && !rows.length ? 'Carregando…'
    : !rows.length ? emptyText
    : !filtered.length ? 'Nenhuma linha casa com a busca e os filtros.' : null

  return (
    <div className="g-root" ref={rootRef} tabIndex={0} onKeyDown={onKeyDown}>
      <div className="g-toolbar">
        {toolbarStart}
        <input className="input g-search" placeholder="Buscar por ID, nome ou texto" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} aria-label="Buscar" />
        {filters.map((f) => (
          <select key={f.id} className="input w-auto" value={general[f.id] ?? ''} onChange={(e) => { setGeneral({ ...general, [f.id]: e.target.value }); setPage(0) }} aria-label={f.title}>
            <option value="">{f.title}: todos</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
        {hasFilter && <button className="btn sm g-clear" onClick={clearFilters}>Limpar filtros</button>}
        <span className="g-spacer" />
        <button className="btn ghost sm" onClick={() => setShowCols(true)}>Colunas</button>
        <button className="btn ghost sm" disabled={exporting} onClick={(e) => openMenu('export', e)}>{exporting ? 'Gerando…' : 'Exportar'}</button>
        {toolbarEnd}
      </div>
      {banner}
      {error && <div className="alert bad slim">Erro ao carregar: {error.message || String(error)}</div>}

      <div className="g-scroll" onContextMenu={(e) => openMenu('ctx', e)}>
        <table className="g-table" style={{ width: 36 + numW + cols.reduce((n, c) => n + width(c), 0) }}>
          <colgroup>
            <col style={{ width: 36 }} /><col style={{ width: numW }} />
            {cols.map((c) => <col key={c.id} style={{ width: width(c) }} />)}
          </colgroup>
          <thead>
            <tr>
              <th className="g-sys g-pin" style={{ left: 0 }}><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Selecionar todas as linhas filtradas" /></th>
              <th className="g-sys g-pin g-num" style={{ left: 36 }}>Nº</th>
              {cols.map((c) => {
                const pinned = pinLeft[c.id] !== undefined
                return (
                  <th key={c.id} className={`${pinned ? 'g-pin' : ''} ${filterActive(colFilters[c.id]) ? 'g-filtered' : ''}`} style={pinned ? { left: pinLeft[c.id] } : undefined}
                    aria-sort={sort?.id === c.id ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button className="g-th" onClick={() => cycleSort(c)} title="Ordenar">
                      <span>{c.title}</span>
                      {sort?.id === c.id && <i>{sort.dir === 1 ? '▲' : '▼'}</i>}
                    </button>
                    <button className="g-thmenu" aria-label={`Opções da coluna ${c.title}`} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); showMenu('col', r.right - 240, r.bottom + 2, { col: c }) }}>⋮</button>
                    <span className="g-resize" onMouseDown={(e) => startResize(e, c)} />
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, ri) => {
              const id = rowId(row)
              const checked = selection.has(id)
              const p = progress?.get(id)
              return (
                <tr key={id} className={checked ? 'g-sel' : ''}>
                  <td className="g-sys g-pin" style={{ left: 0 }}><input type="checkbox" checked={checked} onChange={() => {}} onClick={(e) => toggleRow(row, ri, e.shiftKey)} aria-label={`Selecionar linha ${curPage * pageSize + ri + 1}`} /></td>
                  <td className="g-sys g-pin g-num" style={{ left: 36 }}>{curPage * pageSize + ri + 1}</td>
                  {cols.map((c, ci) => {
                    const inRange = rangeBox && ri >= rangeBox.r1 && ri <= rangeBox.r2 && ci >= rangeBox.c1 && ci <= rangeBox.c2
                    const pinned = pinLeft[c.id] !== undefined
                    const cls = `${pinned ? 'g-pin ' : ''}${inRange ? 'g-range ' : ''}${c.type === 'number' || c.type === 'money' ? 'g-r' : ''}`
                    if (c.id === PROGRESS) {
                      return (
                        <td key={c.id} className={cls} onMouseDown={(e) => cellDown(e, ri, ci)} onMouseEnter={() => cellEnter(ri, ci)}>
                          {p && (
                            <div className="g-prog">
                              <span className={`badge ${p.status === 'FINISHED' && p.hadError ? 'warn' : STATUS_TONE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                              <span className="g-msg" title={p.message}>{p.message}</span>
                              {p.log?.length > 0 && <button className="btn ghost xs" onClick={() => onOpenLog?.(id)} aria-label="Abrir log da linha">log</button>}
                            </div>
                          )}
                        </td>
                      )
                    }
                    return (
                      <td key={c.id} className={cls} style={pinned ? { left: pinLeft[c.id] } : undefined} onMouseDown={(e) => cellDown(e, ri, ci)} onMouseEnter={() => cellEnter(ri, ci)}>
                        <div className="g-cell">{renderCell(c, row)}</div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        {emptyState && (
          <div className="g-emptystate">
            {emptyState}
            {rows.length > 0 && !filtered.length && <div><button className="btn sm" onClick={clearFilters}>Limpar filtros</button></div>}
          </div>
        )}
      </div>

      <div className="g-footer">
        <span>Total <b>{filtered.length.toLocaleString('pt-BR')}</b>{filtered.length !== rows.length && <small> de {rows.length.toLocaleString('pt-BR')}</small>}</span>
        <span>Selecionadas <b data-testid="sel-count">{selectedRows.length.toLocaleString('pt-BR')}</b></span>
        <span>Intervalo <b>{rangeRows.length}</b></span>
        <span className="g-spacer" />
        <select className="input sm w-auto" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0) }} aria-label="Linhas por página">
          {[50, 100, 200, 500].map((n) => <option key={n} value={n}>{n} por página</option>)}
        </select>
        <button className="btn ghost xs" disabled={curPage === 0} onClick={() => setPage(curPage - 1)}>‹ Anterior</button>
        <span>{curPage + 1} / {pages}</span>
        <button className="btn ghost xs" disabled={curPage >= pages - 1} onClick={() => setPage(curPage + 1)}>Próxima ›</button>
      </div>

      {menu?.kind === 'export' && (
        <div className="g-menu" style={{ left: menu.x, top: menu.y }}>
          <div className="g-menu-title">Exportar tabela ({filtered.length} linhas, colunas visíveis)</div>
          <button onClick={() => doExport('xlsx', false)}>Excel (.xlsx)</button>
          <button onClick={() => doExport('csv', false)}>CSV</button>
        </div>
      )}

      {menu?.kind === 'ctx' && (
        <div className="g-menu" style={{ left: menu.x, top: menu.y }}>
          <div className="g-menu-title">{selectedRows.length} linha(s) selecionada(s)</div>
          {copyMenuItems.map((o) => {
            const has = selectedRows.some((r) => { const v = o.get(r); return Array.isArray(v) ? v.length : v !== null && v !== undefined && v !== '' })
            return <button key={o.id} disabled={!has} onClick={() => copyOption(o)}>Copiar {o.title}</button>
          })}
          <button disabled={!rangeBox} onClick={() => { notifyCopy(rangeTSV(), `${rangeRows.length} linha(s)`); setMenu(null) }}>Copiar intervalo destacado</button>
          <hr />
          <button disabled={!rangeBox} onClick={() => { onSelectionChange(new Set([...selection, ...rangeRows.map(rowId)])); setMenu(null) }}>Selecionar intervalo destacado</button>
          <button disabled={!selection.size} onClick={() => { onSelectionChange(new Set()); setMenu(null) }}>Desmarcar todas</button>
          <button disabled={!rangeBox || !selection.size} onClick={() => { const drop = new Set(rangeRows.map(rowId)); onSelectionChange(new Set([...selection].filter((i) => !drop.has(i)))); setMenu(null) }}>Desmarcar as do intervalo</button>
          <hr />
          <button disabled={!selectedRows.length} onClick={() => doExport('xlsx', true)}>Exportar selecionadas (Excel)</button>
          <button disabled={!selectedRows.length} onClick={() => doExport('csv', true)}>Exportar selecionadas (CSV)</button>
          {onDeleteRows && (
            <>
              <hr />
              <button className="danger" disabled={!selectedRows.length} onClick={() => { setConfirmDel({ label: 'linhas selecionadas', ids: selectedRows.map(rowId) }); setMenu(null) }}>Excluir linhas selecionadas</button>
              <button className="danger" disabled={!rangeBox} onClick={() => { setConfirmDel({ label: 'linhas do intervalo', ids: rangeRows.map(rowId) }); setMenu(null) }}>Excluir linhas do intervalo</button>
              <button className="danger" disabled={!filtered.length} onClick={() => { setConfirmDel({ label: 'linhas exibidas', ids: filtered.map(rowId) }); setMenu(null) }}>Excluir todas as exibidas</button>
            </>
          )}
        </div>
      )}

      {menu?.kind === 'col' && (
        <ColumnMenu col={menu.col} x={menu.x} y={menu.y} rows={rows} sort={sort} setSort={setSort} system={menu.col.system}
          filter={colFilters[menu.col.id]} setFilter={(f) => { setColFilters({ ...colFilters, [menu.col.id]: f }); setPage(0) }}
          pinned={layout.pinned.includes(menu.col.id)} onPin={() => { toggleIn('pinned', menu.col.id); setMenu(null) }}
          onHide={() => { toggleIn('hidden', menu.col.id); setMenu(null) }}
          onCopy={() => { notifyCopy(filtered.map((r) => cellText(menu.col, r)).join('\n'), `${filtered.length} valor(es)`); setMenu(null) }}
          onClose={() => setMenu(null)} />
      )}

      {showCols && (
        <ColumnsDialog columns={columns} layout={layout} setLayout={setLayout} onReset={() => setLayout(defaultLayout(columns))} onClose={() => setShowCols(false)} />
      )}

      {confirmDel && (
        <div className="modal-bg" onMouseDown={() => setConfirmDel(null)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>Excluir {confirmDel.ids.length} linha(s)?</h3>
            <p className="muted">Remove as {confirmDel.label} desta lista. Não apaga nada na Meta; elas voltam ao atualizar os dados.</p>
            <div className="row gap end">
              <button className="btn ghost" onClick={() => setConfirmDel(null)}>Cancelar</button>
              <button className="btn g-danger" onClick={() => { onDeleteRows(confirmDel.ids); setConfirmDel(null); setRange(null) }}>Excluir {confirmDel.ids.length}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ColumnMenu({ col, x, y, rows, sort, setSort, filter, setFilter, pinned, onPin, onHide, onCopy, onClose, system }) {
  const kind = filterKind(col)
  const [draft, setDraft] = useState(filter || {})
  const distinct = useMemo(() => {
    if (kind !== 'select') return []
    const vals = col.id === PROGRESS ? STATUS.map((s) => STATUS_LABEL[s]) : [...new Set(rows.map((r) => cellText(col, r)))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    return vals.slice(0, 200)
  }, [kind, col, rows])
  const apply = (f) => { setFilter(f); onClose() }
  const toggleVal = (v) => setDraft((d) => { const cur = d.values || []; return { ...d, values: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } })
  return (
    <div className="g-menu g-colmenu" style={{ left: x, top: y }}>
      <div className="g-menu-title">{col.title}</div>
      <button onClick={() => { setSort({ id: col.id, dir: 1 }); onClose() }}>{sort?.id === col.id && sort.dir === 1 ? '✓ ' : ''}Ordenar crescente</button>
      <button onClick={() => { setSort({ id: col.id, dir: -1 }); onClose() }}>{sort?.id === col.id && sort.dir === -1 ? '✓ ' : ''}Ordenar decrescente</button>
      {sort?.id === col.id && <button onClick={() => { setSort(null); onClose() }}>Tirar ordenação</button>}
      {kind && (
        <form className="g-filterform" onSubmit={(e) => { e.preventDefault(); apply(draft) }}>
          <hr />
          {kind === 'text' && <input className="input sm" autoFocus placeholder="Contém…" value={draft.text || ''} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />}
          {kind === 'number' && (
            <div className="row gap">
              <input className="input sm" type="number" step="any" placeholder="mín." value={draft.min ?? ''} onChange={(e) => setDraft({ ...draft, min: e.target.value })} />
              <input className="input sm" type="number" step="any" placeholder="máx." value={draft.max ?? ''} onChange={(e) => setDraft({ ...draft, max: e.target.value })} />
            </div>
          )}
          {kind === 'date' && (
            <div className="row gap">
              <input className="input sm" type="date" value={draft.from || ''} onChange={(e) => setDraft({ ...draft, from: e.target.value })} aria-label="De" />
              <input className="input sm" type="date" value={draft.to || ''} onChange={(e) => setDraft({ ...draft, to: e.target.value })} aria-label="Até" />
            </div>
          )}
          {kind === 'select' && (
            <div className="g-values">
              {distinct.map((v) => <label key={v}><input type="checkbox" checked={(draft.values || []).includes(v)} onChange={() => toggleVal(v)} /> {v || '(vazio)'}</label>)}
            </div>
          )}
          <div className="row gap">
            <button className="btn sm" type="submit">Filtrar</button>
            {filterActive(filter) && <button className="btn ghost sm" type="button" onClick={() => apply(undefined)}>Limpar</button>}
          </div>
        </form>
      )}
      <hr />
      <button onClick={onCopy}>Copiar conteúdo da coluna</button>
      {!system && <button onClick={onPin}>{pinned ? 'Desafixar' : 'Fixar à esquerda'}</button>}
      {!system && <button onClick={onHide}>Ocultar coluna</button>}
    </div>
  )
}

function ColumnsDialog({ columns, layout, setLayout, onReset, onClose }) {
  const byId = new Map(columns.map((c) => [c.id, c]))
  const order = [...layout.order.filter((id) => byId.has(id)), ...columns.map((c) => c.id).filter((id) => !layout.order.includes(id))]
  const [q, setQ] = useState('')
  const [drag, setDrag] = useState(null)
  const move = (id, to) => {
    const next = order.filter((x) => x !== id)
    next.splice(Math.max(0, Math.min(next.length, to)), 0, id)
    setLayout((l) => ({ ...l, order: next }))
  }
  const toggle = (key, id) => setLayout((l) => ({ ...l, [key]: l[key].includes(id) ? l[key].filter((x) => x !== id) : [...l[key], id] }))
  const list = order.filter((id) => !q || norm(byId.get(id).title).includes(norm(q)))
  const visibleCount = order.filter((id) => !layout.hidden.includes(id)).length
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal g-colsdialog" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Personalizar colunas">
        <div className="modal-head"><h3>Colunas</h3><button className="btn ghost sm" onClick={onClose}>✕</button></div>
        <input className="input" placeholder="Buscar coluna" value={q} onChange={(e) => setQ(e.target.value)} />
        <small className="muted">{visibleCount} de {order.length} visíveis. Arraste ou use as setas para mudar a ordem. Colunas ocultas não entram na exportação.</small>
        <ul className="g-colslist">
          {list.map((id) => {
            const c = byId.get(id)
            const idx = order.indexOf(id)
            return (
              <li key={id} draggable={!q} onDragStart={() => setDrag(id)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag && drag !== id) move(drag, idx); setDrag(null) }} className={layout.hidden.includes(id) ? 'off' : ''}>
                <span className="g-grip" aria-hidden>⠿</span>
                <label><input type="checkbox" checked={!layout.hidden.includes(id)} onChange={() => toggle('hidden', id)} /> {c.title}{c.group && <small className="muted"> · {c.group}</small>}</label>
                <button className={`btn ghost xs ${layout.pinned.includes(id) ? 'on' : ''}`} onClick={() => toggle('pinned', id)} title="Fixar à esquerda">{layout.pinned.includes(id) ? 'fixa' : 'fixar'}</button>
                <button className="btn ghost xs" disabled={!!q || idx === 0} onClick={() => move(id, idx - 1)} aria-label="Subir">↑</button>
                <button className="btn ghost xs" disabled={!!q || idx === order.length - 1} onClick={() => move(id, idx + 1)} aria-label="Descer">↓</button>
              </li>
            )
          })}
        </ul>
        <div className="row gap between">
          <button className="btn ghost sm" onClick={onReset}>Restaurar padrão</button>
          <div className="row gap">
            <button className="btn ghost sm" onClick={() => setLayout((l) => ({ ...l, hidden: [] }))}>Mostrar todas</button>
            <button className="btn sm" onClick={onClose}>Concluir</button>
          </div>
        </div>
      </div>
    </div>
  )
}
