import React from 'react'
import { resources } from '../resources/index.js'
import { PageHead } from '../components/ui.jsx'

const REASON = { api: ['Sem API oficial', 'warn'], escopo: ['Fora do escopo', 'bad'] }

export default function Coverage() {
  const total = resources.reduce((n, r) => n + (r.utilities?.length || 0), 0)
  return (
    <>
      <PageHead title="Cobertura" sub={`${total} utilitários em ${resources.length} telas, todos pela API oficial da Meta. Abaixo, o que existe em cada tela e o que ficou de fora, com o motivo.`} />
      <div className="cards">
        {resources.map((r) => (
          <section className="card" key={r.id}>
            <div className="card-head"><h3>{r.tabLabel ? `${r.title}` : r.title}</h3><a className="btn ghost sm" href={`#/${r.id}`}>Abrir</a></div>
            <small className="muted">{r.columns.length} colunas · {r.utilities?.length || 0} utilitários</small>
            <ul className="list compact">
              {(r.utilities || []).map((u) => <li key={u.id}><span className="dot ok" /><div><strong>{u.title}</strong><small>{u.description}</small></div></li>)}
            </ul>
            {(r.unavailable || []).length > 0 && (
              <details>
                <summary className="small">{r.unavailable.length} item(ns) que não fazemos</summary>
                <ul className="list compact">
                  {r.unavailable.map((u, i) => <li key={i}><span className={`dot ${REASON[u.reason]?.[1] || 'warn'}`} /><div><strong>{u.title} <span className={`badge ${REASON[u.reason]?.[1] || 'warn'}`}>{REASON[u.reason]?.[0] || u.reason}</span></strong><small>{u.note}</small></div></li>)}
                </ul>
              </details>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
