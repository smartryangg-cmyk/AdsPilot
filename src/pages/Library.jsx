import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { Modal, PageHead, copy, useLocal } from '../components/ui.jsx'

export const LIB_KEY = 'adspilot.library'
export const seedLibrary = [
  { id: 1, title: 'Promo frete grátis', tag: 'promoção', text: 'Frete grátis em todo o site acima de R$199 até domingo! 🚚', link: '' },
  { id: 2, title: 'Chamada para aula', tag: 'lançamento', text: 'Hoje às 20h tem aula ao vivo e gratuita. Ative o lembrete!', link: '' },
]

export default function Library() {
  const { toast, go } = useApp()
  const [items, setItems] = useLocal(LIB_KEY, seedLibrary)
  const [edit, setEdit] = useState(null)
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')

  const tags = [...new Set(items.map((i) => i.tag).filter(Boolean))]
  const rows = items.filter((i) => (!tag || i.tag === tag) && (!q || `${i.title} ${i.text}`.toLowerCase().includes(q.toLowerCase())))

  const save = (it) => {
    setItems((all) => it.id ? all.map((x) => (x.id === it.id ? it : x)) : [{ ...it, id: Date.now() }, ...all])
    setEdit(null)
    toast('Salvo na biblioteca')
  }

  return (
    <>
      <PageHead title="Biblioteca de conteúdo" sub="Textos e links prontos para reutilizar nas publicações (fica salvo neste navegador)">
        <button className="btn" onClick={() => setEdit({ title: '', tag: '', text: '', link: '' })}>Novo conteúdo</button>
      </PageHead>
      <div className="toolbar">
        <input className="input" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">Todas as etiquetas</option>
          {tags.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div className="cards">
        {rows.map((it) => (
          <section className="card" key={it.id}>
            <div className="card-head"><h3>{it.title || 'Sem título'}</h3>{it.tag && <span className="badge mute">{it.tag}</span>}</div>
            <p className="pre">{it.text}</p>
            {it.link && <small className="muted">{it.link}</small>}
            <div className="row gap">
              <button className="btn ghost sm" onClick={() => copy(it.text, toast)}>Copiar</button>
              <button className="btn ghost sm" onClick={() => { sessionStorage.setItem('adspilot.draft', JSON.stringify(it)); go('publisher') }}>Usar</button>
              <button className="btn ghost sm" onClick={() => setEdit(it)}>Editar</button>
              <button className="btn ghost sm danger" onClick={() => setItems((all) => all.filter((x) => x.id !== it.id))}>Excluir</button>
            </div>
          </section>
        ))}
        {!rows.length && <div className="empty">Nada na biblioteca ainda.</div>}
      </div>
      {edit && <EditModal item={edit} onClose={() => setEdit(null)} onSave={save} />}
    </>
  )
}

function EditModal({ item, onClose, onSave }) {
  const [it, setIt] = useState(item)
  const f = (k) => ({ value: it[k], onChange: (e) => setIt({ ...it, [k]: e.target.value }) })
  return (
    <Modal title={item.id ? 'Editar conteúdo' : 'Novo conteúdo'} onClose={onClose}>
      <label className="field"><span>Título</span><input className="input" {...f('title')} /></label>
      <label className="field"><span>Etiqueta</span><input className="input" {...f('tag')} placeholder="ex.: promoção" /></label>
      <label className="field"><span>Texto</span><textarea className="input" rows={6} {...f('text')} /></label>
      <label className="field"><span>Link (opcional)</span><input className="input" {...f('link')} placeholder="https://" /></label>
      <div className="row gap end">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn" disabled={!it.text.trim()} onClick={() => onSave(it)}>Salvar</button>
      </div>
    </Modal>
  )
}
