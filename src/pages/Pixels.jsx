import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { Badge, Loader, PageHead, copy, timeAgo, useAsync } from '../components/ui.jsx'

function health(p) {
  if (p.is_unavailable) return ['Indisponível', 'bad']
  if (!p.last_fired_time) return ['Nunca disparou', 'bad']
  const h = (Date.now() - new Date(p.last_fired_time).getTime()) / 3600e3
  if (h < 2) return ['Recebendo eventos', 'ok']
  if (h < 24) return ['Lento', 'warn']
  return ['Parado', 'bad']
}

export default function Pixels() {
  const { api, toast } = useApp()
  const state = useAsync(async () => {
    const accounts = await api.adAccounts()
    const lists = await Promise.all(accounts.map((a) => api.pixels(a.id).then((ps) => ps.map((p) => ({ ...p, _acc: a }))).catch(() => [])))
    // um mesmo pixel pode estar compartilhado com várias contas: agrupa
    const byId = new Map()
    for (const p of lists.flat()) {
      const cur = byId.get(p.id) || { ...p, _accs: [] }
      cur._accs.push(p._acc)
      byId.set(p.id, cur)
    }
    return [...byId.values()]
  }, [api])
  const [open, setOpen] = useState(null)

  return (
    <>
      <PageHead title="Pixels" sub="Saúde dos pixels e com quais contas cada um está compartilhado">
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {(pixels) => (
          <div className="cards">
            {pixels.map((p) => {
              const [label, tone] = health(p)
              return (
                <section key={p.id} className="card">
                  <div className="card-head">
                    <div>
                      <h3>{p.name}</h3>
                      <small className="muted mono link" onClick={() => copy(p.id, toast)}>{p.id}</small>
                    </div>
                    <Badge tone={tone}>{label}</Badge>
                  </div>
                  <dl className="dl">
                    <dt>Último evento</dt><dd>{timeAgo(p.last_fired_time)}</dd>
                    <dt>Dono</dt><dd>{p.owner_business?.name || '—'}</dd>
                    <dt>Contas</dt><dd>{p._accs.map((a) => a.name).join(', ')}</dd>
                  </dl>
                  <button className="btn ghost sm" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Ocultar eventos' : 'Ver eventos'}</button>
                  {open === p.id && <PixelEvents id={p.id} />}
                </section>
              )
            })}
            {!pixels.length && <div className="empty">Nenhum pixel encontrado.</div>}
          </div>
        )}
      </Loader>
    </>
  )
}

function PixelEvents({ id }) {
  const { api } = useApp()
  const st = useAsync(() => api.pixelStats(id), [api, id])
  return (
    <Loader state={st}>
      {(rows) => {
        // a API devolve buckets por hora; soma por evento
        const agg = {}
        for (const r of rows) {
          if (r.data) for (const d of r.data) agg[d.value] = (agg[d.value] || 0) + Number(d.count)
          else agg[r.value] = (agg[r.value] || 0) + Number(r.count)
        }
        const list = Object.entries(agg).sort((a, b) => b[1] - a[1])
        const max = Math.max(1, ...list.map((x) => x[1]))
        return (
          <ul className="events">
            {list.map(([ev, n]) => (
              <li key={ev}>
                <span>{ev}</span>
                <div className="bar"><i style={{ width: `${(n / max) * 100}%` }} /></div>
                <b>{n.toLocaleString('pt-BR')}</b>
              </li>
            ))}
            {!list.length && <li className="muted">Sem eventos recentes.</li>}
          </ul>
        )
      }}
    </Loader>
  )
}
