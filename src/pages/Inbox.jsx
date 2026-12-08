import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Loader, PageHead, timeAgo, useAsync, useLocal } from '../components/ui.jsx'

export default function Inbox() {
  const { api, toast } = useApp()
  const state = useAsync(async () => {
    const pages = await api.pages()
    const convs = (await Promise.all(pages.map((p) => api.conversations(p).then((cs) => cs.map((c) => ({ ...c, _page: p }))).catch(() => [])))).flat()
    convs.sort((a, b) => new Date(b.updated_time) - new Date(a.updated_time))
    return { pages, convs }
  }, [api])
  const [pageFilter, setPageFilter] = useState('')
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [active, setActive] = useState(null)
  const [quick] = useLocal('adspilot.quickreplies', ['Olá! Já vamos te responder 😊', 'Pode me passar o número do pedido?', 'Obrigado pelo contato!'])

  return (
    <>
      <PageHead title="Mensagens" sub="Conversas do Messenger de todas as suas páginas em um só lugar">
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {({ pages, convs }) => {
          const list = convs.filter((c) => (!pageFilter || c._page.id === pageFilter) && (!onlyUnread || c.unread_count > 0))
          return (
            <div className="inbox card flush">
              <div className="inbox-list">
                <div className="toolbar pad">
                  <select className="input sm" value={pageFilter} onChange={(e) => setPageFilter(e.target.value)}>
                    <option value="">Todas as páginas</option>
                    {pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <label className="nowrap small"><input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} /> Não lidas</label>
                </div>
                {list.map((c) => {
                  const other = c.participants?.data?.find((p) => p.id !== c._page.id)
                  return (
                    <button key={c.id} className={`conv ${active?.id === c.id ? 'active' : ''}`} onClick={() => setActive(c)}>
                      <div className="row between"><strong>{other?.name || 'Usuário'}</strong><small className="muted">{timeAgo(c.updated_time)}</small></div>
                      <small className="muted">{c._page.name}</small>
                      <div className="row between"><span className="snippet">{c.snippet}</span>{c.unread_count > 0 && <span className="pill">{c.unread_count}</span>}</div>
                    </button>
                  )
                })}
                {!list.length && <div className="empty">Nenhuma conversa.</div>}
              </div>
              <div className="inbox-thread">
                {active ? <Thread conv={active} quick={quick} toast={toast} /> : <div className="empty">Escolha uma conversa.</div>}
              </div>
            </div>
          )
        }}
      </Loader>
    </>
  )
}

function Thread({ conv, quick, toast }) {
  const { api } = useApp()
  const st = useAsync(() => api.messages(conv._page, conv.id), [api, conv.id])
  const [extra, setExtra] = useState([])
  const [text, setText] = useState('')
  useEffect(() => { setExtra([]); setText('') }, [conv.id])
  const other = conv.participants?.data?.find((p) => p.id !== conv._page.id)

  async function send(t) {
    if (!t.trim()) return
    try {
      await api.sendMessage(conv._page, other.id, t)
      setExtra((e) => [...e, { id: Date.now(), message: t, from: { id: conv._page.id }, created_time: new Date().toISOString() }])
      setText('')
    } catch (e) { toast(e.message, 'bad') }
  }

  return (
    <>
      <div className="thread-head"><strong>{other?.name}</strong><small className="muted"> · via {conv._page.name}</small></div>
      <div className="thread-msgs">
        <Loader state={st}>
          {(msgs) => [...msgs].sort((a, b) => new Date(a.created_time) - new Date(b.created_time)).concat(extra).map((m) => (
            <div key={m.id} className={`msg ${m.from?.id === conv._page.id ? 'me' : ''}`}>
              <p>{m.message}</p><small>{timeAgo(m.created_time)}</small>
            </div>
          ))}
        </Loader>
      </div>
      <div className="quick">
        {quick.map((q) => <button key={q} className="btn ghost xs" onClick={() => setText(q)}>{q}</button>)}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma resposta" />
        <button className="btn" disabled={!text.trim()}>Enviar</button>
      </form>
      <small className="muted small pad">Pela política do Messenger, a página só pode responder até 24 h após a última mensagem da pessoa.</small>
    </>
  )
}
