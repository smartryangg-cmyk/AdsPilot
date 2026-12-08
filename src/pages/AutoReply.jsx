import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, PageHead, timeAgo, useAsync, useLocal } from '../components/ui.jsx'

const seedRules = [
  { id: 1, keywords: 'preço, valor, quanto', reply: 'Oi {nome}! Te mandamos os valores por mensagem 😉', on: true },
  { id: 2, keywords: 'frete, entrega', reply: '{nome}, o frete é grátis acima de R$199. Para outros valores, chama a gente no direct!', on: true },
  { id: 3, keywords: 'link, como agendar, como comprar', reply: 'Oi {nome}, o link está na bio da página 🙌', on: true },
]

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
function match(rules, text) {
  const t = norm(text)
  return rules.find((r) => r.on && r.keywords.split(',').map((k) => norm(k.trim())).filter(Boolean).some((k) => t.includes(k)))
}

export default function AutoReply() {
  const { api, toast } = useApp()
  const [rules, setRules] = useLocal('adspilot.rules', seedRules)
  const [done, setDone] = useLocal('adspilot.replied', [])
  const pages = useAsync(() => api.pages(), [api])
  const [pageId, setPageId] = useState('')
  const [scan, setScan] = useState(null)
  const [busy, setBusy] = useState(false)

  const page = pages.data?.find((p) => p.id === (pageId || pages.data?.[0]?.id))

  async function runScan() {
    if (!page) return
    setBusy(true)
    try {
      const posts = await api.pagePosts(page)
      const all = (await Promise.all(posts.slice(0, 10).map((p) => api.postComments(page, p.id).then((cs) => cs.map((c) => ({ ...c, _post: p }))).catch(() => [])))).flat()
      const items = all
        .filter((c) => c.from?.id !== page.id && !done.includes(c.id) && !c.comment_count)
        .map((c) => ({ ...c, _rule: match(rules, c.message || '') }))
        .filter((c) => c._rule)
      setScan(items)
    } catch (e) { toast(e.message, 'bad') }
    setBusy(false)
  }

  async function replyAll() {
    setBusy(true)
    let ok = 0
    for (const c of scan) {
      const first = (c.from?.name || '').split(' ')[0]
      try {
        await api.replyComment(page, c.id, c._rule.reply.replace(/\{nome\}/g, first))
        ok++
        setDone((d) => [...d, c.id].slice(-2000))
      } catch (e) { toast(e.message, 'bad') }
    }
    setScan([])
    setBusy(false)
    toast(`${ok} comentário(s) respondido(s)`)
  }

  const upd = (id, patch) => setRules((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  return (
    <>
      <PageHead title="Resposta automática" sub="Responda comentários das suas páginas por palavra-chave. Você revisa antes de enviar." />
      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h3>Regras</h3>
            <button className="btn ghost sm" onClick={() => setRules((rs) => [...rs, { id: Date.now(), keywords: '', reply: '', on: true }])}>Nova regra</button>
          </div>
          <p className="muted small">Separe palavras-chave por vírgula. Use {'{nome}'} para o primeiro nome de quem comentou. A primeira regra que bater é usada.</p>
          {rules.map((r) => (
            <div key={r.id} className="rule">
              <div className="row gap">
                <button className={`switch ${r.on ? 'on' : ''}`} onClick={() => upd(r.id, { on: !r.on })} aria-label="Ligar regra"><i /></button>
                <input className="input" value={r.keywords} placeholder="palavras-chave" onChange={(e) => upd(r.id, { keywords: e.target.value })} />
                <button className="btn ghost xs danger" onClick={() => setRules((rs) => rs.filter((x) => x.id !== r.id))}>✕</button>
              </div>
              <textarea className="input" rows={2} value={r.reply} placeholder="resposta" onChange={(e) => upd(r.id, { reply: e.target.value })} />
            </div>
          ))}
        </section>

        <section className="card">
          <div className="card-head"><h3>Executar</h3></div>
          <Loader state={pages}>
            {(list) => (
              <div className="row gap">
                <select className="input" value={page?.id || ''} onChange={(e) => { setPageId(e.target.value); setScan(null) }}>
                  {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="btn" disabled={busy} onClick={runScan}>{busy ? 'Buscando…' : 'Buscar comentários'}</button>
              </div>
            )}
          </Loader>
          {scan && (
            <>
              <p className="small muted">{scan.length} comentário(s) sem resposta batem com suas regras (últimos 10 posts).</p>
              <ul className="list compact">
                {scan.map((c) => (
                  <li key={c.id}>
                    <span className="dot warn" />
                    <div>
                      <strong>{c.from?.name}: “{c.message}”</strong>
                      <small>↳ {c._rule.reply.replace(/\{nome\}/g, (c.from?.name || '').split(' ')[0])} · {timeAgo(c.created_time)}</small>
                    </div>
                    <button className="btn ghost xs" onClick={() => setScan((s) => s.filter((x) => x.id !== c.id))}>Pular</button>
                  </li>
                ))}
              </ul>
              {scan.length > 0 && <button className="btn block" disabled={busy} onClick={replyAll}>Responder {scan.length}</button>}
            </>
          )}
        </section>
      </div>
    </>
  )
}
