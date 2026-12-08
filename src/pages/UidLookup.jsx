import React, { useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { PageHead, copy, downloadCSV } from '../components/ui.jsx'

// Extrai IDs numéricos e tipos a partir de links do Facebook / Meta.
// Não faz consulta externa: só lê o que já está no link.
export function parseFbLink(raw) {
  const s = raw.trim()
  if (!s) return null
  let u
  try { u = new URL(s.startsWith('http') ? s : `https://${s}`) } catch { return { input: s, type: '?', id: /^\d+$/.test(s) ? s : '', note: 'não é um link' } }
  const p = u.pathname.replace(/\/+$/, '')
  const q = u.searchParams
  const seg = p.split('/').filter(Boolean)
  const host = u.hostname

  const r = (type, id, note = '') => ({ input: s, type, id, note })
  if (q.get('act')) return r('Conta de anúncio', q.get('act'))
  if (q.get('business_id')) return r('Business Manager', q.get('business_id'))
  if (/business\.facebook\.com/.test(host) && seg[0] === 'invitation') return r('Convite de BM', '', 'link de convite (o ID não aparece no link)')
  if (q.get('ad_id') || q.get('selected_ad_ids')) return r('Anúncio', q.get('ad_id') || q.get('selected_ad_ids'))
  if (q.get('selected_campaign_ids')) return r('Campanha', q.get('selected_campaign_ids'))
  if (q.get('selected_adset_ids')) return r('Conjunto', q.get('selected_adset_ids'))
  if (p.startsWith('/profile.php') && q.get('id')) return r('Perfil / Página', q.get('id'))
  if (q.get('story_fbid') && q.get('id')) return r('Post', `${q.get('id')}_${q.get('story_fbid')}`, `autor ${q.get('id')}`)
  if (q.get('fbid')) return r('Foto', q.get('fbid'))
  if (q.get('v')) return r('Vídeo', q.get('v'))
  if (q.get('id') && /ads\/library/.test(p)) return r('Biblioteca de anúncios', q.get('id'))
  if (q.get('view_all_page_id')) return r('Página (biblioteca de anúncios)', q.get('view_all_page_id'))
  if (seg[0] === 'groups') {
    if (seg[2] === 'posts' || seg[2] === 'permalink') return r('Post de grupo', seg[3] || '', /^\d+$/.test(seg[1]) ? `grupo ${seg[1]}` : `grupo “${seg[1]}”`)
    return /^\d+$/.test(seg[1] || '') ? r('Grupo', seg[1]) : r('Grupo', '', `apelido “${seg[1]}” (ID não está no link)`)
  }
  if (seg[0] === 'pages' && seg.length >= 3) return r('Página', seg[seg.length - 1])
  if (seg.includes('videos')) return r('Vídeo', seg[seg.indexOf('videos') + 1] || '')
  if (seg.includes('posts')) return r('Post', seg[seg.indexOf('posts') + 1] || '', `página “${seg[0]}”`)
  if (seg[0] === 'reel') return r('Reel', seg[1] || '')
  if (seg[0] === 'events') return r('Evento', seg[1] || '')
  if (seg.length === 1) {
    if (/-(\d{6,})$/.test(seg[0])) return r('Página', seg[0].match(/-(\d{6,})$/)[1])
    if (/^\d+$/.test(seg[0])) return r('Perfil / Página', seg[0])
    return r('Perfil / Página', '', `nome de usuário “${seg[0]}” (ID não está no link)`)
  }
  const anyId = s.match(/\d{8,}/)
  return r('Desconhecido', anyId ? anyId[0] : '', anyId ? 'primeiro número longo encontrado' : '')
}

export default function UidLookup() {
  const { toast } = useApp()
  const [text, setText] = useState('')
  const rows = useMemo(() => text.split(/\r?\n/).map(parseFbLink).filter(Boolean), [text])
  const ids = rows.map((r) => r.id).filter(Boolean)

  return (
    <>
      <PageHead title="Extrair IDs" sub="Cole links de páginas, grupos, posts, contas de anúncio ou BMs e pegue os IDs">
        <button className="btn ghost" disabled={!ids.length} onClick={() => downloadCSV('ids.csv', rows.map((r) => ({ link: r.input, tipo: r.type, id: r.id, obs: r.note })))}>Exportar CSV</button>
        <button className="btn" disabled={!ids.length} onClick={() => copy(ids.join('\n'), toast)}>Copiar {ids.length} ID(s)</button>
      </PageHead>
      <div className="grid2">
        <section className="card">
          <textarea className="input mono" rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={'https://www.facebook.com/profile.php?id=100012345678901\nhttps://www.facebook.com/groups/123456789012345\nhttps://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321'} />
          <p className="muted small">Quando o link usa um apelido (ex.: facebook.com/minhaloja), o ID não está nele. Abra a página e copie o ID em “Sobre” → “Transparência da página”.</p>
        </section>
        <section className="card flush">
          <table className="tbl">
            <thead><tr><th>Tipo</th><th>ID</th><th>Observação</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.type}</td>
                  <td className="mono">{r.id ? <span className="link" onClick={() => copy(r.id, toast)}>{r.id}</span> : <span className="muted">—</span>}</td>
                  <td><small className="muted">{r.note}</small></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={3} className="empty">Cole links à esquerda.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
