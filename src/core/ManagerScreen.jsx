// Tela de gerenciamento: carga de dados + grade + painel de utilitários + execução.
import { notifyRunFinished } from './notify.js'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import DataGrid from './DataGrid.jsx'
import UtilityPanel, { activeSteps, emptyPanelState } from './UtilityPanel.jsx'
import { FAILED, STATUS_LABEL, startRun, summaryText, validateConfig } from './runner.js'
import './panel.css'

const read = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback } catch { return fallback } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* cheio ou indisponível */ } }
const hhmm = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function ManagerScreen({ resource, tabs }) {
  const { api, settings, toast, navGuard } = useApp()
  const rowId = resource.rowId
  const cacheKey = `adspilot.data.${resource.id}`
  const panelKey = `adspilot.panel.${resource.id}`

  // ----- dados -----
  // só guardamos em cache no modo real, e nunca linhas com token de página
  const canCache = !api.demo
  const cached = useMemo(() => (canCache ? read(cacheKey, null) : null), [cacheKey, canCache])
  const [rows, setRows] = useState(cached?.rows || [])
  const [loadedAt, setLoadedAt] = useState(cached?.at || null)
  const [fromCache, setFromCache] = useState(!!cached)
  const [bannerOpen, setBannerOpen] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [selection, setSelection] = useState(new Set())
  const loadingRef = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const saveCache = useCallback((list, at) => {
    if (!canCache) return
    if (list.some((r) => r.access_token)) return
    write(cacheKey, { at, rows: list.slice(0, 5000) })
  }, [cacheKey, canCache])

  const load = useCallback(async () => {
    if (loadingRef.current) return
    loadingRef.current = true
    setLoading(true); setError(null)
    try {
      const list = await resource.load(api)
      if (!alive.current) return
      const at = Date.now()
      setRows(list); setLoadedAt(at); setFromCache(false); setProgress(new Map()); setSelection(new Set())
      saveCache(list, at)
    } catch (e) {
      if (alive.current) setError(e)
    } finally {
      loadingRef.current = false
      if (alive.current) setLoading(false)
    }
  }, [api, resource, saveCache])
  // sem cache, ou com cache que não serve para agir (páginas precisam do token), carrega ao abrir
  useEffect(() => { if (!cached) load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ----- painel -----
  const [panel, setPanelState] = useState(() => ({ ...emptyPanelState, ...read(panelKey, {}) }))
  const setPanel = (p) => { setPanelState(p); write(panelKey, p) }
  const [drawer, setDrawer] = useState(false)
  const utilities = resource.utilities || []

  // ----- execução -----
  const [progress, setProgress] = useState(new Map())
  const [run, setRun] = useState(null) // { handle, total, title, stopping }
  const [doneCount, setDoneCount] = useState(0)
  const [confirm, setConfirm] = useState(null)
  const [logRow, setLogRow] = useState(null)
  const [reloadDlg, setReloadDlg] = useState(null)
  const [leave, setLeave] = useState(null)
  const pending = useRef(new Map())
  const flushTimer = useRef(null)
  const runRef = useRef(null)

  const flush = () => {
    flushTimer.current = null
    const batch = pending.current
    pending.current = new Map()
    if (!alive.current) return
    setProgress((prev) => { const next = new Map(prev); for (const [k, v] of batch) next.set(k, v); return next })
  }
  const onUpdate = (id, state) => {
    pending.current.set(id, state)
    if (!flushTimer.current) flushTimer.current = setTimeout(flush, 80)
  }

  function execute(steps, title, targetRows) {
    const finished = new Set()
    setDoneCount(0)
    setLastFailed(0)
    const handle = startRun({
      api, rows: targetRows, rowId, steps, flow: panel.flow,
      onUpdate: (id, st) => {
        if (['FINISHED', 'ERROR', 'TIMEOUT', 'STOPPED'].includes(st.status) && !finished.has(id)) { finished.add(id); setDoneCount(finished.size) }
        onUpdate(id, st)
      },
      onPatch: () => setRows((list) => [...list]), // o motor já alterou o objeto da linha
    })
    const info = { handle, total: targetRows.length, title, stopping: false }
    runRef.current = info
    setRun(info)
    handle.done.then(({ counts }) => {
      runRef.current = null
      if (!alive.current) return
      flush()
      setRun(null)
      setRows((list) => { saveCache(list, loadedAt || Date.now()); return [...list] })
      const failed = FAILED.reduce((n, s) => n + (counts[s] || 0), 0)
      toast(summaryText(title, counts), failed ? 'bad' : 'ok')
      notifyRunFinished({ title: resource.title, summary: summaryText(title, counts) })
      setLastFailed(failed)
    })
  }
  const [lastFailed, setLastFailed] = useState(0)

  function start() {
    if (loading) return toast('Espere a carga de dados terminar', 'bad')
    if (!api.demo && !settings.token) return toast('Falta o token de acesso (Configurações)', 'bad')
    const target = rows.filter((r) => selection.has(rowId(r)))
    if (!target.length) return toast('Marque ao menos uma linha', 'bad')
    const steps = activeSteps(utilities, panel)
    if (!steps.length) return toast('Ligue ao menos um utilitário no painel', 'bad')
    const bad = steps.find((s) => Object.keys(validateConfig(s.util, s.cfg)).length)
    if (bad) return toast(`Configuração incompleta em “${bad.util.title}”`, 'bad')
    const go = () => { setConfirm(null); execute(steps, steps.length === 1 ? steps[0].util.title : `${steps.length} utilitários`, target) }
    if (steps.length > 1 || steps.some((s) => s.util.danger)) setConfirm({ steps, count: target.length, go })
    else go()
  }
  const stop = () => { run?.handle.stop(); setRun((r) => (r ? { ...r, stopping: true } : r)) }

  // sair com execução ativa: aviso do navegador e bloqueio de troca de tela
  useEffect(() => {
    if (!run) return
    const before = (e) => { e.preventDefault(); e.returnValue = '' }
    addEventListener('beforeunload', before)
    if (navGuard) navGuard.current = (to) => { setLeave(to); return false }
    return () => { removeEventListener('beforeunload', before); if (navGuard) navGuard.current = null }
  }, [run, navGuard])
  useEffect(() => () => { runRef.current?.handle.abort() }, [])

  const selectFailed = () => {
    setSelection(new Set(rows.map(rowId).filter((id) => FAILED.includes(progress.get(id)?.status) || (progress.get(id)?.status === 'FINISHED' && progress.get(id)?.hadError))))
    setLastFailed(0)
  }

  function reloadInfo(groups) {
    setReloadDlg(null)
    const target = rows.filter((r) => selection.has(rowId(r)))
    const util = { title: 'Recarregar informações', run: async (ctx, row) => ({ message: 'Atualizado', patch: await resource.reloadInfo(api, row, groups, { signal: ctx.signal }) }) }
    execute([{ util, cfg: {} }], util.title, target)
  }

  const deleteRows = (ids) => {
    const drop = new Set(ids)
    setRows((list) => { const next = list.filter((r) => !drop.has(rowId(r))); saveCache(next, loadedAt || Date.now()); return next })
    setSelection((s) => new Set([...s].filter((i) => !drop.has(i))))
    toast(`${ids.length} linha(s) removida(s) da lista`)
  }

  const period = resource.toolbar?.period
  const [periodValue, setPeriodValue] = useState(() => period?.get())
  const selCount = rows.filter((r) => selection.has(rowId(r))).length
  const onCount = activeSteps(utilities, panel).length
  const log = logRow && progress.get(logRow)

  const banner = (
    <>
      {fromCache && bannerOpen && loadedAt && (
        <div className="m-banner">
          <span>Dados salvos de <b>{hhmm(loadedAt)}</b>. Status, saldo e permissões podem ter mudado.</span>
          <button className="btn sm" disabled={loading} onClick={load}>Recarregar</button>
          <button className="btn ghost xs" onClick={() => setBannerOpen(false)} aria-label="Fechar aviso">✕</button>
        </div>
      )}
      {error && rows.length > 0 && <div className="m-banner bad"><span>A última carga falhou. O que está na tela é de {loadedAt ? hhmm(loadedAt) : 'antes'} e serve só de referência.</span></div>}
      {run && (
        <div className="m-banner run" role="status">
          <span><b>{run.title}</b>: {doneCount} de {run.total} linha(s)</span>
          <div className="bar"><i style={{ width: `${(doneCount / run.total) * 100}%` }} /></div>
        </div>
      )}
      {!run && lastFailed > 0 && (
        <div className="m-banner bad">
          <span>{lastFailed} linha(s) não terminaram bem. Abra o log de cada uma para ver o motivo.</span>
          <button className="btn sm" onClick={selectFailed}>Selecionar falhas</button>
          <button className="btn ghost xs" onClick={() => setLastFailed(0)} aria-label="Fechar aviso">✕</button>
        </div>
      )}
    </>
  )

  return (
    <div className="m-screen">
      <div className="pagehead">
        <div>
          <h1>{resource.title}</h1>
          {resource.subtitle && <p className="sub">{resource.subtitle}</p>}
        </div>
        <div className="row gap wrap">
          {loadedAt && !fromCache && <small className="muted">Atualizado {hhmm(loadedAt)}</small>}
          {resource.reloadInfo && <button className="btn ghost" disabled={!selCount || !!run || loading} onClick={() => setReloadDlg((resource.reloadGroups || []).map((g) => g.id))}>Recarregar informações</button>}
          <button className="btn ghost" disabled={loading || !!run} onClick={load}>{loading ? 'Carregando…' : 'Atualizar dados'}</button>
          <button className="btn ghost m-drawer-btn" onClick={() => setDrawer(true)}>Utilitários ({onCount})</button>
          {run
            ? <button className="btn m-stop" disabled={run.stopping} onClick={stop}>{run.stopping ? 'Parando…' : 'Parar'}</button>
            : <button className="btn m-start" onClick={start}>Iniciar{selCount ? ` (${selCount})` : ''}</button>}
        </div>
      </div>
      {tabs}
      <div className={`m-body ${panel.collapsed ? 'collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
        <DataGrid storageKey={resource.id} columns={resource.columns} rows={rows} rowId={rowId}
          selection={selection} onSelectionChange={run ? () => {} : setSelection}
          progress={progress} onOpenLog={setLogRow}
          filters={resource.filters || []} copyOptions={resource.copyOptions || []} exportName={resource.exportName || resource.id}
          onDeleteRows={run ? undefined : deleteRows} loading={loading} error={rows.length ? null : error}
          emptyText="Nenhum ativo encontrado para este token." onNotify={toast} banner={banner}
          toolbarStart={period && (
            <select className="input w-auto" value={periodValue} disabled={loading || !!run} aria-label="Período das métricas"
              onChange={(e) => { period.set(e.target.value); setPeriodValue(e.target.value); load() }}>
              {period.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )} />
        {utilities.length > 0 && (
          <>
            <button className="m-collapse" onClick={() => setPanel({ ...panel, collapsed: !panel.collapsed })} aria-label={panel.collapsed ? 'Abrir painel de utilitários' : 'Recolher painel de utilitários'}>{panel.collapsed ? '‹' : '›'}</button>
            {drawer && <div className="m-scrim" onClick={() => setDrawer(false)} />}
            <div className="m-panelwrap">
              <UtilityPanel utilities={utilities} state={panel} setState={setPanel} disabled={!!run} onClose={drawer ? () => setDrawer(false) : null} />
            </div>
          </>
        )}
      </div>

      {confirm && (
        <Dialog title="Confirmar execução" onClose={() => setConfirm(null)}>
          <p>Em <b>{confirm.count}</b> linha(s) selecionada(s), nesta ordem em cada linha:</p>
          <ol className="m-steps">
            {confirm.steps.map((s) => <li key={s.util.id}><b>{s.util.title}</b>{s.util.danger && <span className="badge bad"> difícil de desfazer</span>}<br /><small className="muted">{s.util.description}</small></li>)}
          </ol>
          <div className="row gap end">
            <button className="btn ghost" onClick={() => setConfirm(null)}>Cancelar</button>
            <button className="btn m-start" onClick={confirm.go}>Rodar em {confirm.count} linha(s)</button>
          </div>
        </Dialog>
      )}

      {reloadDlg && (
        <Dialog title="Recarregar informações" onClose={() => setReloadDlg(null)}>
          <p className="muted">Busca de novo os dados de {selCount} linha(s) selecionada(s).</p>
          {(resource.reloadGroups || []).map((g) => (
            <label key={g.id} className="p-check"><input type="checkbox" checked={reloadDlg.includes(g.id)} onChange={() => setReloadDlg(reloadDlg.includes(g.id) ? reloadDlg.filter((x) => x !== g.id) : [...reloadDlg, g.id])} /> <span>{g.title}</span></label>
          ))}
          <div className="row gap end">
            <button className="btn ghost" onClick={() => setReloadDlg(null)}>Cancelar</button>
            <button className="btn" disabled={(resource.reloadGroups || []).length > 0 && !reloadDlg.length} onClick={() => reloadInfo(reloadDlg)}>Recarregar</button>
          </div>
        </Dialog>
      )}

      {log && (
        <Dialog title={`Log da linha ${logRow}`} onClose={() => setLogRow(null)} wide>
          <p><span className="badge mute">{STATUS_LABEL[log.status]}</span> {log.message}</p>
          <ol className="m-log">
            {log.log.map((l, i) => (
              <li key={i} className={l.level}>
                <time>{new Date(l.time).toLocaleTimeString('pt-BR')}</time>
                <b>{l.util}</b>
                <span>{l.step ? `${l.step}: ` : ''}{l.message}</span>
              </li>
            ))}
            {!log.log.length && <li className="muted">Sem registros ainda.</li>}
          </ol>
        </Dialog>
      )}

      {leave && (
        <Dialog title="Há uma execução em andamento" onClose={() => setLeave(null)}>
          <p>Se você sair desta tela, a execução é interrompida. O que já foi enviado à Meta não é desfeito.</p>
          <div className="row gap end">
            <button className="btn" onClick={() => setLeave(null)}>Ficar</button>
            <button className="btn ghost" onClick={() => { run?.handle.abort(); if (navGuard) navGuard.current = null; const to = leave; setLeave(null); location.hash = `#/${to}` }}>Sair da tela</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

export function Dialog({ title, onClose, children, wide }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="btn ghost sm" onClick={onClose} aria-label="Fechar">✕</button></div>
        {children}
      </div>
    </div>
  )
}
