import React, { useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Modal, PageHead, copy, useLocal } from '../components/ui.jsx'
import {
  LIB_KEY as KEY, seedLibrary as SEED, duplicateItem, exportLibrary, filterLibrary, importLibrary, normalizeLibrary, pickContent, splitTags,
} from '../tools/content.js'
import { checkSpintax, countVariations } from '../tools/spintax.js'
import { downloadJSON, readFileText } from '../tools/download.js'
import './pages.css'

export const LIB_KEY = KEY
export const seedLibrary = SEED

/** Biblioteca já normalizada (aceita o formato antigo salvo no navegador). */
export function useLibrary() {
  const [raw, setRaw] = useLocal(LIB_KEY, SEED)
  const items = useMemo(() => normalizeLibrary(raw), [raw])
  const setItems = (fn) => setRaw((cur) => (typeof fn === 'function' ? fn(normalizeLibrary(cur)) : fn))
  return [items, setItems]
}

const variationsOf = (it) => [it.text, ...it.variations].filter(Boolean).reduce((s, t) => s + countVariations(t), 0)

export default function Library() {
  const { toast, go } = useApp()
  const [items, setItems] = useLibrary()
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [previews, setPreviews] = useState({}) // id -> texto sorteado
  const fileRef = useRef(null)

  const tags = [...new Set(items.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const rows = filterLibrary(items, { q, tag })

  const save = (it) => {
    const clean = { ...it, updated: new Date().toISOString() }
    setItems((all) => (all.some((x) => x.id === it.id) ? all.map((x) => (x.id === it.id ? clean : x)) : [clean, ...all]))
    setEdit(null)
    toast('Salvo na biblioteca')
  }

  async function onImport(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const data = JSON.parse(await readFileText(f))
      const r = importLibrary(items, data)
      setItems(r.items)
      toast(`${r.added} item(ns) importado(s)${r.skipped ? `, ${r.skipped} ignorado(s) sem texto` : ''}`)
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Arquivo não é um JSON válido' : err.message, 'bad')
    }
  }

  return (
    <>
      <PageHead title="Biblioteca de conteúdo" sub="Textos e links prontos para reutilizar nas publicações, com variações e spintax. Fica salvo só neste navegador.">
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} data-testid="lib-import" />
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>Importar JSON</button>
        <button className="btn ghost" disabled={!items.length} onClick={() => downloadJSON('biblioteca-adspilot.json', exportLibrary(items))}>Exportar JSON</button>
        <button className="btn" onClick={() => setEdit({ id: '', title: '', tags: [], text: '', link: '', variations: [] })}>Novo conteúdo</button>
      </PageHead>
      <div className="toolbar">
        <input className="input" placeholder="Buscar no título, texto, link ou etiqueta" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <div className="u-tags" role="group" aria-label="Etiquetas">
          <button className={`u-chip ${!tag ? 'on' : ''}`} onClick={() => setTag('')}>Todas ({items.length})</button>
          {tags.map((t) => <button key={t} className={`u-chip ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>{t} ({items.filter((i) => i.tags.includes(t)).length})</button>)}
        </div>
      </div>
      <div className="cards">
        {rows.map((it) => {
          const n = variationsOf(it)
          return (
            <section className="card" key={it.id} data-lib={it.id}>
              <div className="card-head">
                <h3>{it.title || 'Sem título'}</h3>
                <small className="muted nowrap" title="Variações possíveis (texto + variações, com spintax)">{n > 1 ? `${n > 9999 ? '9999+' : n} variações` : '1 versão'}</small>
              </div>
              {it.tags.length > 0 && <div className="u-tags">{it.tags.map((t) => <span key={t} className="badge mute">{t}</span>)}</div>}
              <p className="u-card-text">{it.text || it.variations[0]}</p>
              {it.variations.length > 0 && <small className="muted">+ {it.variations.length} variação(ões) de texto</small>}
              {it.link && <small className="muted" style={{ overflowWrap: 'anywhere' }}>🔗 {it.link}</small>}
              {previews[it.id] && <p className="u-preview" data-testid="spin-preview">{previews[it.id]}</p>}
              <div className="row gap wrap">
                <button className="btn ghost sm" onClick={() => setPreviews((p) => ({ ...p, [it.id]: pickContent(it) }))}>Sortear</button>
                <button className="btn ghost sm" onClick={() => copy(previews[it.id] || pickContent(it), toast)}>Copiar</button>
                <button className="btn ghost sm" onClick={() => { sessionStorage.setItem('adspilot.draft', JSON.stringify({ libId: it.id, text: it.text, link: it.link })); go('publisher') }}>Usar</button>
                <button className="btn ghost sm" onClick={() => setEdit(it)}>Editar</button>
                <button className="btn ghost sm" onClick={() => { const d = duplicateItem(it); setItems((all) => { const i = all.findIndex((x) => x.id === it.id); const n = [...all]; n.splice(i + 1, 0, d); return n }); toast('Duplicado') }}>Duplicar</button>
                <button className="btn ghost sm danger" onClick={() => setDel(it)}>Excluir</button>
              </div>
            </section>
          )
        })}
        {!rows.length && <div className="empty">{items.length ? 'Nada encontrado com esses filtros.' : 'Nada na biblioteca ainda.'}</div>}
      </div>
      {edit && <EditModal item={edit} onClose={() => setEdit(null)} onSave={save} />}
      {del && (
        <Modal title="Excluir conteúdo" onClose={() => setDel(null)}>
          <p>Excluir “{del.title || 'Sem título'}” da biblioteca? Isso não mexe em nada já publicado.</p>
          <div className="row gap end">
            <button className="btn ghost" onClick={() => setDel(null)}>Cancelar</button>
            <button className="btn u-danger" onClick={() => { setItems((all) => all.filter((x) => x.id !== del.id)); setDel(null); toast('Excluído') }}>Excluir</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function EditModal({ item, onClose, onSave }) {
  const [it, setIt] = useState({ ...item, tagsText: item.tags.join(', '), varText: item.variations.join('\n---\n') })
  const [sample, setSample] = useState('')
  const f = (k) => ({ value: it[k], onChange: (e) => setIt({ ...it, [k]: e.target.value }) })
  const variations = it.varText.split(/\n-{3,}\n/).map((v) => v.trim()).filter(Boolean)
  const problems = [...new Set([it.text, ...variations].flatMap(checkSpintax))]
  const n = [it.text, ...variations].filter(Boolean).reduce((s, t) => s + countVariations(t), 0)
  const linkBad = it.link.trim() && !/^https?:\/\/\S+$/i.test(it.link.trim())
  const tooLong = it.text.length > 20000
  const ok = (it.text.trim() || variations.length) && !linkBad && !tooLong

  return (
    <Modal title={item.id ? 'Editar conteúdo' : 'Novo conteúdo'} onClose={onClose}>
      <label className="field"><span>Título</span><input className="input" {...f('title')} /></label>
      <label className="field"><span>Etiquetas (separadas por vírgula)</span><input className="input" {...f('tagsText')} placeholder="ex.: promoção, black friday" /></label>
      <label className="field"><span>Texto · use {'{opção 1|opção 2}'} para sortear trechos</span><textarea className="input" rows={5} {...f('text')} /></label>
      <label className="field"><span>Outras variações (opcional; separe com uma linha ---)</span><textarea className="input" rows={3} {...f('varText')} placeholder={'Outra versão do texto\n---\nMais uma versão'} /></label>
      <label className="field"><span>Link (opcional)</span><input className="input" {...f('link')} placeholder="https://" /></label>
      {linkBad && <p className="u-err">O link precisa começar com http:// ou https://</p>}
      {tooLong && <p className="u-err">Texto acima de 20.000 caracteres</p>}
      {problems.map((p) => <p key={p} className="u-err">Spintax: {p}</p>)}
      <div className="row between wrap">
        <small className="muted">{it.text.length} caracteres · {n > 9999 ? '9999+' : n} variação(ões) possíveis</small>
        <button className="btn ghost sm" disabled={!it.text.trim() && !variations.length} onClick={() => setSample(pickContent({ text: it.text, variations }))}>Pré-visualizar sorteio</button>
      </div>
      {sample && <p className="u-preview" data-testid="spin-sample">{sample}</p>}
      <div className="row gap end">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn" disabled={!ok} onClick={() => {
          const { tagsText, varText, ...rest } = it
          onSave({ ...rest, id: item.id || `lib_${Date.now().toString(36)}`, title: it.title.trim(), text: it.text.trim(), link: it.link.trim(), tags: splitTags(tagsText), variations })
        }}>Salvar</button>
      </div>
    </Modal>
  )
}
