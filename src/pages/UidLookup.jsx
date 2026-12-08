import React, { useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { PageHead, copy, downloadCSV } from '../components/ui.jsx'
import { TYPES, parseText, toCsvRows } from '../tools/ids.js'
import './pages.css'

const EXAMPLE = [
  'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321&selected_campaign_ids=120200000000001',
  'https://business.facebook.com/latest/settings/ad-accounts/1234567890?business_id=555666777',
  'https://www.facebook.com/profile.php?id=100012345678901',
  'https://www.facebook.com/groups/123456789012345/posts/987654321098765',
  'https://www.facebook.com/lojaaurora',
].join('\n')

export default function UidLookup() {
  const { api, toast } = useApp()
  const [text, setText] = useState('')
  const [dedupe, setDedupe] = useState(true)
  const [typeFilter, setTypeFilter] = useState('')
  const [resolved, setResolved] = useState({}) // username(minúsculo) -> { id, name } | { error }
  const [busy, setBusy] = useState(false)
  const stopRef = useRef(false)

  const parsed = useMemo(() => parseText(text, { dedupe }), [text, dedupe])
  const rows = useMemo(() => parsed.rows.map((r) => {
    const res = r.username && resolved[r.username.toLowerCase()]
    if (res?.id) return { ...r, type: 'page', label: TYPES.page, id: res.id, note: `“${r.username}” → ${res.name || 'Página'} (resolvido pela API)`, needsApi: false, resolvable: false }
    if (res?.error) return { ...r, note: `“${r.username}”: ${res.error}`, failed: true }
    return r
  }), [parsed, resolved])

  const typesPresent = [...new Set(rows.map((r) => r.label))]
  const shown = rows.filter((r) => !typeFilter || r.label === typeFilter)
  const ids = [...new Set(shown.map((r) => r.id).filter(Boolean))]
  const pending = rows.filter((r) => r.resolvable && r.username && !resolved[r.username.toLowerCase()]?.id)
  const counts = { ok: rows.filter((r) => r.id).length, api: rows.filter((r) => r.needsApi && !r.id).length, none: rows.filter((r) => !r.id && !r.needsApi).length }

  async function resolveAll() {
    if (!pending.length) return
    setBusy(true); stopRef.current = false
    let ok = 0, fail = 0
    // 1º: as Páginas do próprio token (não gasta chamada por linha)
    let mine = []
    try { mine = await api.list('me/accounts', { fields: 'id,name,username' }) } catch { /* segue linha a linha */ }
    const byUser = new Map(mine.filter((p) => p.username).map((p) => [p.username.toLowerCase(), p]))
    const names = [...new Set(pending.map((r) => r.username))]
    for (const u of names) {
      if (stopRef.current) break
      const key = u.toLowerCase()
      const own = byUser.get(key)
      let res
      if (own) res = { id: own.id, name: own.name }
      else {
        try {
          const j = await api.get(u, { fields: 'id,name' })
          res = j?.id ? { id: String(j.id), name: j.name } : { error: 'a API não devolveu ID' }
        } catch (e) {
          res = { error: `não resolvido (${e.message}). Só Páginas públicas ou suas são resolvidas; perfis de pessoas não.` }
        }
      }
      res.id ? ok++ : fail++
      setResolved((m) => ({ ...m, [key]: res }))
    }
    setBusy(false)
    toast(`${ok} resolvido(s)${fail ? `, ${fail} com erro` : ''}`, fail && !ok ? 'bad' : 'ok')
  }

  return (
    <>
      <PageHead title="Extrair IDs" sub="Cole links ou textos do Facebook e do Gerenciador de Anúncios: os IDs são lidos do próprio link, sem consultar nada">
        <button className="btn ghost" disabled={!shown.length} onClick={() => downloadCSV('ids.csv', toCsvRows(shown))}>Exportar CSV</button>
        <button className="btn" disabled={!ids.length} onClick={() => copy(ids.join('\n'), toast)}>Copiar {ids.length} ID(s)</button>
      </PageHead>
      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h3>Links e textos</h3>
            <div className="row gap">
              {!text && <button className="btn ghost sm" onClick={() => setText(EXAMPLE)}>Ver exemplo</button>}
              {text && <button className="btn ghost sm" onClick={() => { setText(''); setResolved({}) }}>Limpar</button>}
            </div>
          </div>
          <textarea className="input mono u-nowrap-area" wrap="off" rows={13} value={text} onChange={(e) => setText(e.target.value)} aria-label="Links"
            placeholder={'Um por linha. Ex.:\nhttps://www.facebook.com/profile.php?id=100012345678901\nhttps://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321\nact_123456789'} />
          <label className="u-check"><input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Ignorar IDs repetidos{parsed.dupes ? ` (${parsed.dupes} ignorado(s))` : ''}</label>
          <div className="u-params">
            <strong className="small">O que é reconhecido</strong>
            <p className="u-hint">Contas (act_ e links do Gerenciador), business_id, campanhas/conjuntos/anúncios (selected_campaign_ids etc.), pixel/conjunto de dados, Páginas (/pages/, endereço antigo com número, view_all_page_id), perfil ou Página com profile.php?id=, posts (/posts/, story_fbid), fotos (fbid=), vídeos (/videos/, watch?v=), reels, grupos e eventos com número no link.</p>
            <p className="u-hint">Links com <b>pfbid</b>, nomes de usuário e links curtos não trazem o ID numérico: ficam marcados. Nomes de usuário de <b>Páginas</b> podem ser resolvidos pela API com o seu token.</p>
            <p className="u-hint"><b>Perfis de pessoas não são resolvidos</b>: a API oficial não permite descobrir o ID de uma pessoa pelo nome de usuário, e esta ferramenta não raspa perfis.</p>
          </div>
        </section>

        <section className="card flush">
          <div className="toolbar pad" style={{ paddingTop: 12 }}>
            <div className="u-stats">
              <span className="u-stat"><b>{counts.ok}</b> com ID</span>
              <span className="u-stat"><b>{counts.api}</b> precisam da API</span>
              <span className="u-stat"><b>{counts.none}</b> sem ID</span>
            </div>
            <select className="input sm w-auto" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filtrar tipo">
              <option value="">Todos os tipos</option>
              {typesPresent.map((t) => <option key={t}>{t}</option>)}
            </select>
            {pending.length > 0 && (busy
              ? <button className="btn ghost sm" onClick={() => { stopRef.current = true }}>Parar</button>
              : <button className="btn sm" onClick={resolveAll}>Resolver pela API ({pending.length})</button>)}
          </div>
          <div className="u-table-wrap">
            <table className="tbl">
              <thead><tr><th>Tipo</th><th>ID</th><th>Origem</th></tr></thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={i} data-type={r.type}>
                    <td>
                      {r.label}
                      {r.needsApi && !r.id && <><br /><span className={`badge ${r.failed ? 'bad' : 'warn'}`}>{r.failed ? 'erro na API' : 'precisa da API'}</span></>}
                    </td>
                    <td className="mono">{r.id ? <span className="link" title="Copiar" onClick={() => copy(r.id, toast)}>{r.id}</span> : <span className="muted">—</span>}</td>
                    <td><span className="u-src" title={r.source}>{r.line}: {r.source}</span>{r.note && <small className={r.failed ? 'u-err' : 'muted'}>{r.note}</small>}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={3} className="empty">Cole links à esquerda.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  )
}
