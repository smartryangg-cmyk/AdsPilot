import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, PageHead, useAsync, useLocal } from '../components/ui.jsx'
import { LIB_KEY, seedLibrary } from './Library.jsx'

export default function Publisher() {
  const { api, toast } = useApp()
  const pages = useAsync(() => api.pages(), [api])
  const [library] = useLocal(LIB_KEY, seedLibrary)
  const draft = JSON.parse(sessionStorage.getItem('adspilot.draft') || 'null')
  const [text, setText] = useState(draft?.text || '')
  const [link, setLink] = useState(draft?.link || '')
  const [when, setWhen] = useState('')
  const [sel, setSel] = useState(new Set())
  const [log, setLog] = useState([])
  const [busy, setBusy] = useState(false)

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function publish() {
    if (when && new Date(when).getTime() < Date.now() + 10 * 60e3) {
      toast('O agendamento precisa ser pelo menos 10 minutos no futuro', 'bad')
      return
    }
    sessionStorage.removeItem('adspilot.draft')
    setBusy(true)
    const targets = pages.data.filter((p) => sel.has(p.id))
    const out = []
    for (const p of targets) {
      try {
        const r = await api.publishPost(p, { message: text, link, scheduled: when || null })
        out.push({ page: p.name, ok: true, info: when ? `agendado (${r.id})` : `publicado (${r.id})` })
      } catch (e) {
        out.push({ page: p.name, ok: false, info: e.message })
      }
      setLog([...out])
    }
    setBusy(false)
    toast(`${out.filter((o) => o.ok).length} de ${targets.length} concluído(s)`)
  }

  return (
    <>
      <PageHead title="Publicar em páginas" sub="Escreva uma vez e publique ou agende em várias páginas suas" />
      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h3>Conteúdo</h3>
            <select className="input w-auto sm" value="" onChange={(e) => { const it = library.find((x) => String(x.id) === e.target.value); if (it) { setText(it.text); setLink(it.link || '') } }}>
              <option value="">Usar da biblioteca…</option>
              {library.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
            </select>
          </div>
          <label className="field"><span>Texto</span><textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="O que você quer publicar?" /></label>
          <label className="field"><span>Link (opcional)</span><input className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" /></label>
          <label className="field"><span>Agendar para (opcional)</span><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
          <small className="muted">{text.length} caracteres</small>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Páginas</h3>
            {pages.data && <button className="btn ghost sm" onClick={() => setSel(sel.size === pages.data.length ? new Set() : new Set(pages.data.map((p) => p.id)))}>{sel.size === pages.data?.length ? 'Limpar' : 'Todas'}</button>}
          </div>
          <Loader state={pages}>
            {(list) => (
              <ul className="checklist">
                {list.map((p) => (
                  <li key={p.id}>
                    <label><input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} /> {p.name} <small className="muted">{p.category}</small></label>
                  </li>
                ))}
              </ul>
            )}
          </Loader>
          <button className="btn block" disabled={busy || !text.trim() || !sel.size} onClick={publish}>
            {busy ? 'Enviando…' : when ? `Agendar em ${sel.size} página(s)` : `Publicar em ${sel.size} página(s)`}
          </button>
          {log.length > 0 && (
            <ul className="list compact">
              {log.map((l, i) => <li key={i}><span className={`dot ${l.ok ? 'ok' : 'bad'}`} /><div><strong>{l.page}</strong><small>{l.info}</small></div></li>)}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
