import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, Modal, PageHead, timeAgo, useAsync, useLocal } from '../components/ui.jsx'
import { buildReply, findRule, normalizeRules, planReplies, seedRules } from '../tools/autoreply.js'
import { checkSpintax } from '../tools/spintax.js'
import { notifyRunFinished } from '../core/notify.js'
import './pages.css'

const SKIP_LABEL = { own: 'da própria Página', history: 'já respondidos (histórico)', answered: 'já respondidos pela Página', nested: 'respostas de 2º nível', noRule: 'sem regra', overLimit: 'acima do limite' }

export default function AutoReply() {
  const { api, toast, navGuard } = useApp()
  const [rawRules, setRawRules] = useLocal('adspilot.rules', seedRules)
  const rules = useMemo(() => normalizeRules(rawRules), [rawRules])
  const setRules = (fn) => setRawRules((cur) => fn(normalizeRules(cur)))
  const [history, setHistory] = useLocal('adspilot.replied', [])
  const [opts, setOpts] = useLocal('adspilot.autoreply.opts', { onlyTopLevel: true, limit: 20, posts: 10 })
  const pages = useAsync(() => api.pages(), [api])
  const [pageId, setPageId] = useState('')
  const [plan, setPlan] = useState(null) // { items, skipped, scanned }
  const [pick, setPick] = useState(new Set())
  const [status, setStatus] = useState({}) // commentId -> { ok, msg }
  const [busy, setBusy] = useState('') // '', 'scan', 'send'
  const [sample, setSample] = useState('')
  const [showHist, setShowHist] = useState(false)
  const stopRef = useRef(false)

  const page = pages.data?.find((p) => p.id === (pageId || pages.data?.[0]?.id))
  const doneIds = useMemo(() => history.map((h) => (typeof h === 'string' ? h : h.id)), [history])

  useEffect(() => {
    if (busy !== 'send' || !navGuard) return
    navGuard.current = () => { toast('Pare o envio antes de sair desta tela', 'bad'); return false }
    return () => { navGuard.current = null }
  }, [busy])

  async function scan() {
    if (!page) return
    setBusy('scan'); setStatus({}); setPlan(null)
    try {
      const t = { token: page.access_token }
      const posts = (await api.pagePosts(page)).slice(0, Math.max(1, Number(opts.posts) || 10))
      const lists = await Promise.all(posts.map((p) => api.list(`${p.id}/comments`, {
        fields: 'id,message,from,created_time,comment_count,parent{id}',
        filter: opts.onlyTopLevel ? 'toplevel' : 'stream', order: 'reverse_chronological',
      }, { max: 200, ...t }).then((cs) => cs.map((c) => ({ ...c, parent_id: c.parent_id || c.parent?.id, _post: p }))).catch(() => [])))
      let comments = lists.flat()
      if (opts.onlyTopLevel) {
        // comentário com respostas: confere se alguma é da própria Página
        comments = await Promise.all(comments.map(async (c) => {
          if (!c.comment_count) return c
          try {
            const rs = await api.list(`${c.id}/comments`, { fields: 'id,from' }, { max: 100, ...t })
            return { ...c, answeredByPage: rs.some((r) => r.from?.id === page.id) }
          } catch { return c }
        }))
      }
      const r = planReplies(comments, { rules, pageId: page.id, done: doneIds, onlyTopLevel: opts.onlyTopLevel, limit: opts.limit })
      setPlan({ ...r, scanned: comments.length, posts: posts.length })
      setPick(new Set(r.items.map((i) => i.comment.id)))
    } catch (e) { toast(e.message, 'bad') }
    setBusy('')
  }

  async function send() {
    const items = plan.items.filter((i) => pick.has(i.comment.id))
    if (!items.length) return
    setBusy('send'); stopRef.current = false
    let ok = 0, err = 0
    for (const it of items) {
      if (stopRef.current) break
      try {
        await api.replyComment(page, it.comment.id, it.reply)
        ok++
        setStatus((s) => ({ ...s, [it.comment.id]: { ok: true, msg: 'Respondido' } }))
        setHistory((h) => [...h, { id: it.comment.id, at: new Date().toISOString(), page: page.name, who: it.comment.from?.name || '', comment: it.comment.message, reply: it.reply }].slice(-2000))
      } catch (e) {
        err++
        setStatus((s) => ({ ...s, [it.comment.id]: { ok: false, msg: e.message } }))
      }
    }
    setPick(new Set())
    setBusy('')
    const left = items.length - ok - err
    const summary = `${ok} comentário(s) respondido(s)${err ? `, ${err} com erro` : ''}${left ? `, ${left} não enviado(s)` : ''} · ${page.name}`
    toast(summary, err && !ok ? 'bad' : 'ok')
    notifyRunFinished({ title: 'Resposta automática', summary })
  }

  const upd = (id, patch) => setRules((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const move = (i, d) => setRules((rs) => { const n = [...rs]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n })
  const testRule = sample.trim() ? findRule(rules, sample) : null
  const pending = plan?.items.filter((i) => !status[i.comment.id]) || []

  return (
    <>
      <PageHead title="Resposta automática" sub="Responda comentários das suas próprias Páginas por palavra-chave. Você revisa tudo antes de enviar." />
      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h3>Regras <small className="muted">a primeira que bater é usada</small></h3>
            <button className="btn ghost sm" onClick={() => setRules((rs) => [...rs, { id: `r${Date.now()}`, keywords: '', mode: 'any', exclude: '', reply: '', on: true }])}>Nova regra</button>
          </div>
          <p className="u-hint">Palavras separadas por vírgula (ignora maiúsculas e acentos). Regra sem palavras responde a todos. Na resposta, {'{nome}'} vira o primeiro nome de quem comentou e {'{a|b}'} sorteia um trecho.</p>
          {rules.map((r, i) => {
            const probs = checkSpintax(r.reply)
            return (
              <div key={r.id} className="rule" data-rule={r.id}>
                <div className="row gap">
                  <button className={`switch ${r.on ? 'on' : ''}`} onClick={() => upd(r.id, { on: !r.on })} aria-label="Ligar regra"><i /></button>
                  <input className="input" value={r.keywords} placeholder="contém… (ex.: preço, valor)" onChange={(e) => upd(r.id, { keywords: e.target.value })} aria-label="Palavras-chave" />
                  <div className="u-seg" title="Como as palavras-chave combinam">
                    <button className={r.mode === 'any' ? 'on' : ''} onClick={() => upd(r.id, { mode: 'any' })}>Qualquer</button>
                    <button className={r.mode === 'all' ? 'on' : ''} onClick={() => upd(r.id, { mode: 'all' })}>Todas</button>
                  </div>
                </div>
                <input className="input sm" value={r.exclude} placeholder="não contém… (opcional)" onChange={(e) => upd(r.id, { exclude: e.target.value })} aria-label="Não contém" />
                <textarea className="input" rows={2} value={r.reply} placeholder="resposta" onChange={(e) => upd(r.id, { reply: e.target.value })} aria-label="Resposta" />
                {probs.map((p) => <p key={p} className="u-err">Spintax: {p}</p>)}
                <div className="row gap end">
                  <button className="btn ghost xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">↑</button>
                  <button className="btn ghost xs" disabled={i === rules.length - 1} onClick={() => move(i, 1)} aria-label="Descer">↓</button>
                  <button className="btn ghost xs danger" onClick={() => setRules((rs) => rs.filter((x) => x.id !== r.id))}>Excluir</button>
                </div>
              </div>
            )
          })}
          <div className="u-params">
            <strong className="small">Testar as regras</strong>
            <input className="input sm" value={sample} onChange={(e) => setSample(e.target.value)} placeholder="Digite um comentário de exemplo" aria-label="Comentário de exemplo" />
            {sample.trim() && (testRule
              ? <p className="u-preview" data-testid="rule-test">{buildReply(testRule, { from: { name: 'Maria Silva' } })}</p>
              : <p className="u-hint">Nenhuma regra ligada responderia a esse comentário.</p>)}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h3>Executar</h3><button className="btn ghost sm" onClick={() => setShowHist(true)}>Histórico ({history.length})</button></div>
          <p className="u-hint">Só lê comentários das Páginas que o seu token administra (GET /me/accounts) e responde com o token da própria Página.</p>
          <Loader state={pages}>
            {(list) => (
              <div className="row gap wrap">
                <select className="input u-grow" value={page?.id || ''} onChange={(e) => { setPageId(e.target.value); setPlan(null) }} aria-label="Página">
                  {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="btn" disabled={!!busy || !page} onClick={scan}>{busy === 'scan' ? 'Buscando…' : 'Buscar comentários'}</button>
              </div>
            )}
          </Loader>
          <div className="u-params">
            <label className="u-check"><input type="checkbox" checked={opts.onlyTopLevel} onChange={(e) => setOpts({ ...opts, onlyTopLevel: e.target.checked })} /> Só comentários de 1º nível que a Página ainda não respondeu</label>
            <div className="row gap wrap">
              <span className="small">Últimos</span>
              <input className="input sm w-80" type="number" min="1" max="50" value={opts.posts} onChange={(e) => setOpts({ ...opts, posts: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} aria-label="Posts" />
              <span className="small">posts · no máximo</span>
              <input className="input sm w-80" type="number" min="1" max="200" value={opts.limit} onChange={(e) => setOpts({ ...opts, limit: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} aria-label="Limite por execução" />
              <span className="small">respostas por execução</span>
            </div>
          </div>

          {plan && (
            <>
              <p className="small" data-testid="plan-summary">
                <b>{plan.items.length}</b> comentário(s) para responder · {plan.scanned} lido(s) em {plan.posts} post(s)
                {Object.entries(plan.skipped).filter(([, n]) => n).map(([k, n]) => <span key={k} className="muted"> · {n} {SKIP_LABEL[k]}</span>)}
              </p>
              {plan.items.length > 0 && <p className="u-hint">Pré-visualização: é exatamente isto que será enviado. Desmarque o que não quiser.</p>}
              <ul className="list compact">
                {plan.items.map((it) => {
                  const st = status[it.comment.id]
                  return (
                    <li key={it.comment.id} data-comment={it.comment.id}>
                      {st ? <span className={`dot ${st.ok ? 'ok' : 'bad'}`} /> : <input type="checkbox" checked={pick.has(it.comment.id)} disabled={!!busy} onChange={() => setPick((s) => { const n = new Set(s); n.has(it.comment.id) ? n.delete(it.comment.id) : n.add(it.comment.id); return n })} aria-label="Responder este" />}
                      <div>
                        <strong>{it.comment.from?.name || 'Alguém'}: “{it.comment.message}”</strong>
                        <small>↳ {it.reply}</small>
                        <small className="muted"> · {timeAgo(it.comment.created_time)}{st ? ` · ${st.msg}` : ''}</small>
                      </div>
                      {!st && <button className="btn ghost xs" disabled={!!busy} title="Sortear outra resposta" onClick={() => setPlan((p) => ({ ...p, items: p.items.map((x) => (x.comment.id === it.comment.id ? { ...x, reply: buildReply(x.rule, x.comment) } : x)) }))}>↻</button>}
                    </li>
                  )
                })}
              </ul>
              {busy === 'send'
                ? <button className="btn block u-danger" onClick={() => { stopRef.current = true }}>Parar</button>
                : pending.length > 0 && <button className="btn block" disabled={!pick.size || !!busy} onClick={send}>Responder {[...pick].filter((id) => !status[id]).length} comentário(s)</button>}
            </>
          )}
        </section>
      </div>

      {showHist && (
        <Modal title={`Histórico de respostas (${history.length})`} onClose={() => setShowHist(false)}>
          <p className="u-hint">Fica neste navegador e evita responder o mesmo comentário duas vezes.</p>
          <ul className="list compact u-history">
            {[...history].reverse().slice(0, 200).map((h, i) => typeof h === 'string'
              ? <li key={i}><div><small className="mono">{h}</small></div></li>
              : <li key={h.id + i}><div><strong>{h.who ? `${h.who}: ` : ''}“{h.comment}”</strong><small>↳ {h.reply} · {h.page} · {timeAgo(h.at)}</small></div></li>)}
            {!history.length && <li className="muted small">Nada respondido ainda.</li>}
          </ul>
          <div className="row gap end">
            <button className="btn ghost danger" disabled={!history.length} onClick={() => { setHistory([]); toast('Histórico limpo') }}>Limpar histórico</button>
            <button className="btn" onClick={() => setShowHist(false)}>Fechar</button>
          </div>
        </Modal>
      )}
    </>
  )
}
