import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, PageHead, useAsync, useLocal } from '../components/ui.jsx'
import { useLibrary } from './Library.jsx'
import { pickContent } from '../tools/content.js'
import { checkSpintax, countVariations, spin } from '../tools/spintax.js'
import { MAX_AHEAD_MS, MIN_AHEAD_MS, toLocalInput, validateSchedule } from '../tools/schedule.js'
import { notifyRunFinished } from '../core/notify.js'
import './pages.css'

const STATUS = { queued: 'Na fila', running: 'Publicando…', ok: 'Concluído', error: 'Erro', stopped: 'Não enviado (parado)' }

export default function Publisher() {
  const { api, toast, navGuard } = useApp()
  const pages = useAsync(() => api.pages(), [api])
  const [library] = useLibrary()
  const [draft] = useState(() => { try { return JSON.parse(sessionStorage.getItem('adspilot.draft') || 'null') } catch { return null } })
  useEffect(() => { sessionStorage.removeItem('adspilot.draft') }, [])
  const fromLib = draft?.libId && library.some((i) => i.id === draft.libId)
  const [mode, setMode] = useState(fromLib ? 'library' : 'text')
  const [libId, setLibId] = useState(fromLib ? draft.libId : '')
  const [text, setText] = useState(fromLib ? '' : draft?.text || '')
  const [link, setLink] = useState(draft?.link || '')
  const [when, setWhen] = useState('')
  const [interval, setIntervalS] = useLocal('adspilot.publisher.interval', 5)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(new Set())
  const [rows, setRows] = useState(new Map()) // pageId -> { status, message, url, content }
  const [running, setRunning] = useState(false)
  const [sample, setSample] = useState('')
  const stopRef = useRef(false)

  const item = library.find((i) => i.id === libId)
  const content = mode === 'library' ? item : { text, variations: [] }
  const hasContent = !!(content && (content.text?.trim() || content.variations?.length))
  const schedule = validateSchedule(when)
  const problems = mode === 'text' ? checkSpintax(text) : []
  const nVar = content ? [content.text, ...(content.variations || [])].filter(Boolean).reduce((s, t) => s + countVariations(t), 0) : 0
  const linkBad = link.trim() && !/^https?:\/\/\S+$/i.test(link.trim())

  const list = pages.data || []
  const shown = list.filter((p) => !q || `${p.name} ${p.id} ${p.category || ''}`.toLowerCase().includes(q.toLowerCase()))
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const failed = [...rows.entries()].filter(([, r]) => r.status === 'error' || r.status === 'stopped').map(([id]) => id)
  const done = [...rows.values()].filter((r) => r.status === 'ok' || r.status === 'error').length
  const total = rows.size

  // não deixa trocar de tela no meio da publicação
  useEffect(() => {
    if (!running || !navGuard) return
    navGuard.current = () => { toast('Pare a publicação antes de sair desta tela', 'bad'); return false }
    return () => { navGuard.current = null }
  }, [running])

  const patch = (id, p) => setRows((m) => { const n = new Map(m); n.set(id, { ...(n.get(id) || {}), ...p }); return n })

  const wait = async (ms) => { const end = Date.now() + ms; while (Date.now() < end && !stopRef.current) await new Promise((r) => setTimeout(r, Math.min(200, end - Date.now()))) }

  async function run(targetIds, retry = false) {
    if (!hasContent) { toast(mode === 'library' ? 'Escolha um item da biblioteca' : 'Escreva o texto do post', 'bad'); return }
    if (problems.length) { toast(`Spintax: ${problems[0]}`, 'bad'); return }
    if (linkBad) { toast('O link precisa começar com http:// ou https://', 'bad'); return }
    const sch = validateSchedule(when)
    if (!sch.ok) { toast(sch.error, 'bad'); return }
    const targets = list.filter((p) => targetIds.includes(p.id))
    if (!targets.length) { toast('Escolha ao menos uma página', 'bad'); return }
    stopRef.current = false
    setRunning(true)
    setRows((m) => { const n = new Map(retry ? m : []); for (const p of targets) n.set(p.id, { status: 'queued', message: '' }); return n })
    let ok = 0, err = 0, stopped = 0
    for (let i = 0; i < targets.length; i++) {
      const p = targets[i]
      if (stopRef.current) { patch(p.id, { status: 'stopped', message: '' }); stopped++; continue }
      const message = mode === 'library' ? pickContent(item) : spin(text)
      patch(p.id, { status: 'running', message: '', content: message })
      try {
        const r = await api.publishPost(p, { message, link: link.trim() || undefined, scheduled: sch.empty ? null : sch.date.toISOString() })
        const id = r.id || r.post_id
        patch(p.id, {
          status: 'ok',
          message: sch.empty ? `Publicado · ${id}` : `Agendado para ${sch.date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · ${id}`,
          url: sch.empty && id ? `https://www.facebook.com/${id}` : '',
        })
        ok++
      } catch (e) {
        patch(p.id, { status: 'error', message: e.message })
        err++
      }
      if (i < targets.length - 1 && Number(interval) > 0) await wait(Number(interval) * 1000)
    }
    setRunning(false)
    const summary = `${ok} concluída(s), ${err} com erro${stopped ? `, ${stopped} não enviada(s)` : ''}`
    toast(`${summary}`, err && !ok ? 'bad' : 'ok')
    notifyRunFinished({ title: sch.empty ? 'Publicar em páginas' : 'Agendar em páginas', summary })
  }

  const now = Date.now()
  return (
    <>
      <PageHead title="Publicar em páginas" sub="Escreva uma vez e publique ou agende em várias páginas suas (Graph API: POST /{página}/feed)" />
      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h3>Conteúdo</h3>
            <div className="u-seg" role="tablist">
              <button className={mode === 'text' ? 'on' : ''} onClick={() => setMode('text')}>Texto</button>
              <button className={mode === 'library' ? 'on' : ''} onClick={() => setMode('library')}>Da biblioteca</button>
            </div>
          </div>
          {mode === 'text' ? (
            <label className="field"><span>Texto · {'{a|b|c}'} sorteia um trecho para cada página</span>
              <textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="O que você quer publicar?" aria-label="Texto" />
            </label>
          ) : (
            <label className="field"><span>Item da biblioteca · texto e variações sorteados para cada página</span>
              <select className="input" value={libId} onChange={(e) => { setLibId(e.target.value); const it = library.find((x) => x.id === e.target.value); if (it) setLink(it.link || '') }} aria-label="Item da biblioteca">
                <option value="">Escolha…</option>
                {library.map((i) => <option key={i.id} value={i.id}>{i.title || i.text.slice(0, 50)}</option>)}
              </select>
              {item && <p className="u-card-text small">{item.text}</p>}
            </label>
          )}
          {problems.map((p) => <p key={p} className="u-err">Spintax: {p}</p>)}
          <div className="row between wrap">
            <small className="muted">{mode === 'text' ? `${text.length} caracteres · ` : ''}{nVar > 1 ? `${nVar > 9999 ? '9999+' : nVar} variações possíveis` : 'sem variações'}</small>
            <button className="btn ghost sm" disabled={!hasContent} onClick={() => setSample(mode === 'library' ? pickContent(item) : spin(text))}>Pré-visualizar sorteio</button>
          </div>
          {sample && hasContent && <p className="u-preview" data-testid="pub-sample">{sample}</p>}
          <label className="field"><span>Link (opcional)</span><input className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" aria-label="Link" /></label>
          {linkBad && <p className="u-err">O link precisa começar com http:// ou https://</p>}
          <div className="u-split">
            <label className="field"><span>Agendar para (opcional)</span>
              <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} min={toLocalInput(now + MIN_AHEAD_MS)} max={toLocalInput(now + MAX_AHEAD_MS)} aria-label="Agendar para" />
            </label>
            <label className="field"><span>Intervalo entre páginas (segundos)</span>
              <input className="input" type="number" min="0" max="600" value={interval} onChange={(e) => setIntervalS(Math.max(0, Math.min(600, Number(e.target.value) || 0)))} aria-label="Intervalo" />
            </label>
          </div>
          {when && (schedule.ok ? <p className="u-ok">Será agendado para {schedule.date.toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })}</p> : <p className="u-err" data-testid="schedule-error">{schedule.error}</p>)}
          <p className="u-hint">Agendamento: entre 10 minutos e 30 dias no futuro (regra da API). Sem data, publica na hora.</p>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Páginas <small className="muted">{sel.size} de {list.length}</small></h3>
            {pages.data && <button className="btn ghost sm" disabled={running} onClick={() => setSel(sel.size === list.length ? new Set() : new Set(list.map((p) => p.id)))}>{sel.size === list.length ? 'Limpar' : 'Todas'}</button>}
          </div>
          {list.length > 6 && <input className="input sm" placeholder="Buscar página por nome ou ID" value={q} onChange={(e) => setQ(e.target.value)} />}
          <Loader state={pages}>
            {() => (
              <ul className="u-pages checklist">
                {shown.map((p) => (
                  <li key={p.id}>
                    <label><input type="checkbox" checked={sel.has(p.id)} disabled={running} onChange={() => toggle(p.id)} /> <span className="u-grow">{p.name} <small className="muted">{p.category}</small></span></label>
                  </li>
                ))}
                {!shown.length && <li className="muted small">Nenhuma página {q ? 'com esse filtro' : 'neste token'}.</li>}
              </ul>
            )}
          </Loader>
          {running
            ? <button className="btn block u-danger" onClick={() => { stopRef.current = true }}>Parar</button>
            : <button className="btn block" disabled={!hasContent || !sel.size} onClick={() => run(list.filter((p) => sel.has(p.id)).map((p) => p.id))}>
                {when ? `Agendar em ${sel.size} página(s)` : `Publicar em ${sel.size} página(s)`}
              </button>}

          {total > 0 && (
            <div className="u-stack" data-testid="pub-progress">
              <div className="row between"><strong className="small">Progresso</strong><span className="u-count">{done} de {total}</span></div>
              <div className="u-bar"><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
              <ul className="u-progress">
                {list.filter((p) => rows.has(p.id)).map((p) => {
                  const r = rows.get(p.id)
                  return (
                    <li key={p.id} data-status={r.status}>
                      <span className={`u-st ${r.status}`} />
                      <div>
                        <strong>{p.name}</strong> <span className="muted small">· {STATUS[r.status]}</span>
                        {r.message && <small className={r.status === 'error' ? 'u-err' : ''}>{r.message}</small>}
                        {r.content && r.status !== 'error' && <small title={r.content}>“{r.content.length > 90 ? r.content.slice(0, 90) + '…' : r.content}”</small>}
                      </div>
                      {r.url ? <a className="small" href={r.url} target="_blank" rel="noreferrer">Ver post ↗</a> : <span />}
                    </li>
                  )
                })}
              </ul>
              {!running && failed.length > 0 && <button className="btn ghost sm" onClick={() => run(failed, true)}>Repetir só as que falharam ({failed.length})</button>}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
