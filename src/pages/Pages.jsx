import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { num } from '../api.js'
import { Loader, PageHead, copy, timeAgo, useAsync } from '../components/ui.jsx'

export default function Pages() {
  const { api, toast } = useApp()
  const state = useAsync(() => api.pages(), [api])
  const [open, setOpen] = useState(null)

  return (
    <>
      <PageHead title="Minhas páginas" sub="Páginas que você administra, com as publicações recentes">
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {(pages) => (
          <div className="cards">
            {pages.map((p) => (
              <section className="card" key={p.id}>
                <div className="card-head">
                  <div className="row gap">
                    {p.picture?.data?.url ? <img className="avatar" src={p.picture.data.url} alt="" /> : <span className="avatar">{p.name[0]}</span>}
                    <div>
                      <h3>{p.name}</h3>
                      <small className="muted">{p.category}</small>
                    </div>
                  </div>
                </div>
                <dl className="dl">
                  <dt>Curtidas</dt><dd>{num(p.fan_count)}</dd>
                  <dt>Seguidores</dt><dd>{num(p.followers_count)}</dd>
                  <dt>ID</dt><dd className="mono link" onClick={() => copy(p.id, toast)}>{p.id}</dd>
                </dl>
                <div className="row gap">
                  <button className="btn ghost sm" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Ocultar posts' : 'Posts recentes'}</button>
                  <a className="btn ghost sm" href="#/publisher">Publicar</a>
                </div>
                {open === p.id && <PagePosts page={p} />}
              </section>
            ))}
            {!pages.length && <div className="empty">Nenhuma página encontrada para este token.</div>}
          </div>
        )}
      </Loader>
    </>
  )
}

function PagePosts({ page }) {
  const { api } = useApp()
  const st = useAsync(() => api.pagePosts(page), [api, page.id])
  return (
    <Loader state={st}>
      {(posts) => (
        <ul className="posts">
          {posts.map((p) => (
            <li key={p.id}>
              <p>{p.message || <i className="muted">(sem texto)</i>}</p>
              <small className="muted">{timeAgo(p.created_time)} · {num(p.reactions?.summary?.total_count)} reações · {num(p.comments?.summary?.total_count)} comentários</small>
            </li>
          ))}
          {!posts.length && <li className="muted">Sem posts.</li>}
        </ul>
      )}
    </Loader>
  )
}
