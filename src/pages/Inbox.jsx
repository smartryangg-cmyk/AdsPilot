import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, Modal, PageHead, timeAgo, useAsync, useLocal } from '../components/ui.jsx'
import { formatRemaining, messagingWindow, searchConversations } from '../tools/messaging.js'
import './pages.css'

const QUICK_DEFAULT = ['Olá! Já vamos te responder 😊', 'Pode me passar o número do pedido?', 'Obrigado pelo contato!']

export default function Inbox() {
  const { api, toast } = useApp()
  const state = useAsync(async () => {
    const pages = await api.pages()
    const failed = []
    const convs = (await Promise.all(pages.map((p) => api.conversations(p).then((cs) => cs.map((c) => ({ ...c, _page: p }))).catch((e) => { failed.push(`${p.name}: ${e.message}`); return [] })))).flat()
    convs.sort((a, b) => new Date(b.updated_time) - new Date(a.updated_time))
    return { pages, convs, failed }
  }, [api])
  const [pageFilter, setPageFilter] = useState('')
  const [tab, setTab] = useState('all') // all | unread
  const [q, setQ] = useState('')
  const [activeId, setActiveId] = useState(null)
  const [read, setRead] = useLocal('adspilot.inbox.read', {}) // convId -> updated_time visto
  const [quick, setQuick] = useLocal('adspilot.quickreplies', QUICK_DEFAULT)
  const [editQuick, setEditQuick] = useState(false)

  const unreadOf = (c) => (c.unread_count > 0 && read[c.id] !== c.updated_time ? c.unread_count : 0)

  return (
    <>
      <PageHead title="Mensagens" sub="Conversas do Messenger de todas as suas Páginas em um só lugar">
        <button className="btn ghost" onClick={() => setEditQuick(true)}>Respostas rápidas</button>
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {({ pages, convs, failed }) => {
          const byPage = convs.filter((c) => !pageFilter || c._page.id === pageFilter)
          const list = searchConversations(byPage, q).filter((c) => tab === 'all' || unreadOf(c) > 0)
          const nUnread = byPage.filter((c) => unreadOf(c) > 0).length
          const active = convs.find((c) => c.id === activeId)
          return (
            <>
              {failed.length > 0 && <div className="alert warn slim">Não deu para ler algumas Páginas: {failed.join(' · ')}</div>}
              <div className="inbox card flush">
                <div className="inbox-list">
                  <div className="toolbar pad">
                    <select className="input sm" value={pageFilter} onChange={(e) => setPageFilter(e.target.value)} aria-label="Página">
                      <option value="">Todas as páginas ({convs.length})</option>
                      {pages.map((p) => <option key={p.id} value={p.id}>{p.name} ({convs.filter((c) => c._page.id === p.id).length})</option>)}
                    </select>
                    <input className="input sm" placeholder="Buscar nome ou mensagem" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar conversa" />
                  </div>
                  <div className="u-inbox-tabs">
                    <button className={`u-chip ${tab === 'all' ? 'on' : ''}`} onClick={() => setTab('all')}>Todas</button>
                    <button className={`u-chip ${tab === 'unread' ? 'on' : ''}`} onClick={() => setTab('unread')} data-testid="tab-unread">Não lidas ({nUnread})</button>
                  </div>
                  {list.map((c) => {
                    const other = c.participants?.data?.find((p) => p.id !== c._page.id)
                    const n = unreadOf(c)
                    return (
                      <button key={c.id} className={`conv ${activeId === c.id ? 'active' : ''}`} onClick={() => { setActiveId(c.id); if (n) setRead((r) => ({ ...r, [c.id]: c.updated_time })) }}>
                        <div className="row between"><strong>{other?.name || 'Usuário'}</strong><small className="muted">{timeAgo(c.updated_time)}</small></div>
                        <small className="muted">{c._page.name}</small>
                        <div className="row between"><span className="snippet">{c.snippet}</span>{n > 0 && <span className="pill">{n}</span>}</div>
                      </button>
                    )
                  })}
                  {!list.length && <div className="empty">{q || tab === 'unread' ? 'Nenhuma conversa com esse filtro.' : 'Nenhuma conversa.'}</div>}
                </div>
                <div className="inbox-thread">
                  {active ? <Thread key={active.id} conv={active} quick={quick} toast={toast} onSent={(t) => { active.snippet = t; active.updated_time = new Date().toISOString(); setRead((r) => ({ ...r, [active.id]: active.updated_time })) }} />
                    : <div className="empty">Escolha uma conversa.</div>}
                </div>
              </div>
            </>
          )
        }}
      </Loader>
      {editQuick && <QuickModal list={quick} onClose={() => setEditQuick(false)} onSave={(l) => { setQuick(l); setEditQuick(false); toast('Respostas rápidas salvas') }} />}
    </>
  )
}

function Thread({ conv, quick, toast, onSent }) {
  const { api } = useApp()
  const st = useAsync(() => api.messages(conv._page, conv.id), [api, conv.id])
  const [extra, setExtra] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [now, setNow] = useState(Date.now())
  const endRef = useRef(null)
  const other = conv.participants?.data?.find((p) => p.id !== conv._page.id)
  const msgs = useMemo(() => [...(st.data || [])].sort((a, b) => new Date(a.created_time) - new Date(b.created_time)).concat(extra), [st.data, extra])
  const win = messagingWindow(msgs, conv._page.id, now)

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [msgs.length])

  async function send(t) {
    const body = t.trim()
    if (!body || sending) return
    if (!win.open) { toast('Fora da janela de 24 h: a Página não pode mais responder esta conversa pelo Messenger', 'bad'); return }
    setSending(true)
    try {
      await api.sendMessage(conv._page, other.id, body)
      setExtra((e) => [...e, { id: `local_${Date.now()}`, message: body, from: { id: conv._page.id }, created_time: new Date().toISOString() }])
      setText('')
      onSent?.(body)
    } catch (e) { toast(e.message, 'bad') }
    setSending(false)
  }

  return (
    <>
      <div className="thread-head"><strong>{other?.name}</strong><small className="muted"> · via {conv._page.name}</small></div>
      <div className="thread-msgs">
        <Loader state={st}>
          {() => msgs.map((m) => (
            <div key={m.id} className={`msg ${m.from?.id === conv._page.id ? 'me' : ''}`}>
              <p>{m.message}</p><small>{timeAgo(m.created_time)}</small>
            </div>
          ))}
        </Loader>
        <div ref={endRef} />
      </div>
      {!st.loading && (
        win.open
          ? <div className="u-window open" data-testid="window">Janela de resposta aberta: fecha em {formatRemaining(win.remainingMs)} (24 h após a última mensagem da pessoa).</div>
          : <div className="u-window closed" data-testid="window">
              <b>Janela de 24 h encerrada.</b> Pela política de mensagens da Meta, a Página só pode responder até 24 h depois da última mensagem da pessoa{win.lastUserAt ? ` (foi ${timeAgo(win.lastUserAt.toISOString())})` : ''}. O envio fica bloqueado até ela escrever de novo. Mensagens fora da janela exigem etiquetas especiais aprovadas pela Meta, que este painel não usa.
            </div>
      )}
      <div className="quick">
        {quick.map((q, i) => <button key={i} className="btn ghost xs" disabled={!win.open} onClick={() => setText(q)} title={q}>{q.length > 40 ? q.slice(0, 40) + '…' : q}</button>)}
      </div>
      <form className="u-composer" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <textarea className="input" rows={1} value={text} disabled={!win.open || st.loading} onChange={(e) => setText(e.target.value)} aria-label="Mensagem"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }}
          placeholder={win.open ? 'Escreva uma resposta (Enter envia)' : 'Envio bloqueado: fora da janela de 24 h'} />
        <button className="btn" disabled={!text.trim() || !win.open || sending}>{sending ? 'Enviando…' : 'Enviar'}</button>
      </form>
    </>
  )
}

function QuickModal({ list, onClose, onSave }) {
  const [items, setItems] = useState(list)
  const [draft, setDraft] = useState('')
  const add = () => { const t = draft.trim(); if (t.length < 3) return; setItems((l) => [...l, t]); setDraft('') }
  return (
    <Modal title="Respostas rápidas" onClose={onClose}>
      <p className="u-hint">Ficam salvas neste navegador. Não guarde senhas, códigos ou dados de pagamento aqui.</p>
      <ul className="list compact">
        {items.map((q, i) => (
          <li key={i}>
            <div><input className="input sm" style={{ width: '100%' }} value={q} onChange={(e) => setItems((l) => l.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Resposta ${i + 1}`} /></div>
            <button className="btn ghost xs danger" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>Excluir</button>
          </li>
        ))}
      </ul>
      <div className="row gap">
        <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder="Nova resposta (mín. 3 caracteres)" aria-label="Nova resposta rápida" />
        <button className="btn ghost" disabled={draft.trim().length < 3} onClick={add}>Adicionar</button>
      </div>
      <div className="row gap end">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn" onClick={() => onSave(items.map((x) => x.trim()).filter((x) => x.length >= 3))}>Salvar</button>
      </div>
    </Modal>
  )
}
