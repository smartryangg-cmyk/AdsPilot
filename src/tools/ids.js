// Analisador de links e textos do Facebook / Meta: extrai IDs que JÁ ESTÃO no texto.
// Não faz nenhuma chamada externa e não tenta descobrir IDs de perfis de pessoas.

export const TYPES = {
  adaccount: 'Conta de anúncio',
  business: 'Business Manager',
  campaign: 'Campanha',
  adset: 'Conjunto de anúncios',
  ad: 'Anúncio',
  pixel: 'Pixel / conjunto de dados',
  page: 'Página',
  profile: 'Perfil ou Página',
  post: 'Post',
  photo: 'Foto',
  video: 'Vídeo',
  reel: 'Reel',
  group: 'Grupo',
  event: 'Evento',
  album: 'Álbum',
  adlibrary: 'Anúncio (Biblioteca de anúncios)',
  catalog: 'Catálogo',
  bmuser: 'Pessoa do Business (ID no BM)',
  app: 'App',
  username: 'Nome de usuário',
  number: 'Número (tipo desconhecido)',
  unknown: 'Sem ID no link',
}

const FB_HOST = /(^|\.)(facebook\.com|fb\.com|fb\.me|fb\.watch|messenger\.com)$/i
// primeiros segmentos que não são nome de usuário
const RESERVED = new Set(['watch', 'reel', 'reels', 'groups', 'events', 'marketplace', 'gaming', 'stories', 'photo', 'photo.php', 'photos', 'permalink.php', 'story.php', 'share', 'hashtag', 'login', 'login.php', 'settings', 'help', 'business', 'ads', 'adsmanager', 'pages', 'profile.php', 'search', 'friends', 'notifications', 'messages', 'bookmarks', 'privacy', 'policies', 'legal', 'latest', 'home.php', 'video.php', 'media', 'l.php', 'dialog', 'sharer', 'sharer.php', 'plugins', 'tr', 'events_manager2', 'commerce_manager', 'billing_hub', 'campaigns', 'business_locations', 'pg'])

const isNum = (s) => /^\d+$/.test(String(s || ''))
const ids = (v) => String(v || "").split(/[,\s]+/).map((x) => x.trim()).filter(isNum)

function mk(type, id, extra = {}) {
  return { type, label: TYPES[type] || type, id: id ? String(id) : '', note: '', needsApi: false, resolvable: false, ...extra }
}

/** Analisa uma linha (link ou texto). Devolve uma lista de achados (um link pode ter vários IDs). */
export function parseLine(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return []
  const out = []
  const push = (type, id, extra) => { if (!out.some((o) => o.type === type && o.id === String(id ?? '') && id)) out.push(mk(type, id, extra)) }

  // texto livre que não é link
  const looksUrl = /^(https?:\/\/|www\.|m\.|web\.|mbasic\.|business\.|adsmanager\.|[\w-]+\.facebook\.com|facebook\.com|fb\.(com|me|watch))/i.test(s)
  if (!looksUrl) {
    for (const m of s.matchAll(/\bact_(\d+)\b/g)) push('adaccount', `act_${m[1]}`)
    if (out.length) return out
    if (isNum(s)) return [mk('number', s, { note: 'só o número: o tipo não dá para saber pelo texto' })]
    if (/^pfbid\w+$/i.test(s)) return [mk('post', '', { needsApi: true, note: 'ID “pfbid” não é numérico: precisa da API (GET /{página}/posts traz o ID numérico)' })]
    if (/^@?[\w.]{3,}$/.test(s) && !/^\d/.test(s)) return [mk('username', '', { username: s.replace(/^@/, ''), needsApi: true, resolvable: true, note: `nome de usuário “${s.replace(/^@/, '')}”: só a API resolve (apenas Páginas)` })]
    const nums = [...new Set(s.match(/\b\d{6,}\b/g) || [])]
    return nums.length ? nums.map((n) => mk('number', n, { note: 'número encontrado no texto' })) : [mk('unknown', '', { note: 'não parece um link do Facebook/Meta' })]
  }

  let u
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return [mk('unknown', '', { note: 'link inválido' })] }
  const host = u.hostname.toLowerCase()
  if (!FB_HOST.test(host)) return [mk('unknown', '', { note: `domínio ${host} não é do Facebook/Meta` })]
  if (/^(fb\.me|fb\.watch)$/.test(host) || /^(l|lm)\.facebook\.com$/.test(host)) return [mk('unknown', '', { note: 'link curto ou de redirecionamento: abra no navegador e cole o link completo' })]

  const q = u.searchParams
  const seg = u.pathname.split('/').filter(Boolean).map((x) => decodeURIComponent(x))
  const first = (seg[0] || '').toLowerCase()

  // ----- Gerenciador de Anúncios / Business / Gerenciador de Eventos -----
  for (const key of ['act', 'ad_account_id', 'account_id']) for (const v of ids(q.get(key))) push('adaccount', `act_${v}`)
  for (const m of s.matchAll(/\bact_(\d+)\b/g)) push('adaccount', `act_${m[1]}`)
  for (const key of ['business_id', 'global_scope_id']) for (const v of ids(q.get(key))) push('business', v)
  for (const key of ['selected_campaign_ids', 'campaign_ids', 'campaign_id']) for (const v of ids(q.get(key))) push('campaign', v)
  for (const key of ['selected_adset_ids', 'adset_ids', 'adset_id']) for (const v of ids(q.get(key))) push('adset', v)
  for (const key of ['selected_ad_ids', 'ad_ids', 'ad_id']) for (const v of ids(q.get(key))) push('ad', v)
  for (const key of ['pixel_id', 'dataset_id']) for (const v of ids(q.get(key))) push('pixel', v)
  for (const v of ids(q.get('catalog_id'))) push('catalog', v)
  for (const v of ids(q.get('page_id') || q.get('view_all_page_id'))) push('page', v)
  for (const v of ids(q.get('asset_id'))) push('page', v, { note: 'asset_id: costuma ser Página; confira o tipo' })

  // /events_manager2/list/pixel/123 ou /dataset/123
  const em = seg.findIndex((x) => x === 'pixel' || x === 'dataset')
  if (em >= 0 && isNum(seg[em + 1])) push('pixel', seg[em + 1])
  // business.facebook.com/settings/<tipo>/<id> (com ou sem /latest)
  const st = seg.indexOf('settings')
  if (st >= 0 && isNum(seg[st + 2])) {
    const kind = seg[st + 1]
    const map = { 'ad-accounts': 'adaccount', pages: 'page', pixels: 'pixel', 'events-dataset-news': 'pixel', 'data-sources': 'pixel', people: 'bmuser', 'product-catalogs': 'catalog', apps: 'app', 'instagram-account-v2s': 'profile' }
    const t = map[kind]
    if (t) push(t, t === 'adaccount' ? `act_${seg[st + 2]}` : seg[st + 2], t === 'bmuser' ? { note: 'ID da pessoa dentro do Business, não é perfil do Facebook' } : {})
  }
  if (/(^|\.)business\.facebook\.com$/.test(host) || /^adsmanager\.facebook\.com$/.test(host) || first === 'adsmanager' || first === 'events_manager2' || first === 'billing_hub') {
    if (seg[0] === 'invitation' || q.get('token')) push('unknown', '', { note: 'link de convite: o ID não aparece no link' })
    if (!out.length) push('unknown', '', { note: 'link do Gerenciador sem ID na URL' })
    return out
  }

  // ----- Biblioteca de anúncios -----
  if (first === 'ads' && seg[1] === 'library') {
    for (const v of ids(q.get('id'))) push('adlibrary', v)
    if (!out.length) push('unknown', '', { note: 'busca da Biblioteca de anúncios sem ID' })
    return out
  }

  // ----- perfil / Página / posts -----
  if (first === 'profile.php' && isNum(q.get('id'))) {
    if (isNum(q.get('sk')) || q.get('v')) { /* nada */ }
    push('profile', q.get('id'), { note: 'ID numérico já está no link' })
  }
  if (q.get('story_fbid')) {
    const sf = q.get('story_fbid')
    if (isNum(sf) && isNum(q.get('id'))) push('post', `${q.get('id')}_${sf}`, { note: `autor ${q.get('id')} · post ${sf}` })
    else if (isNum(sf)) push('post', sf)
    else if (/^pfbid/i.test(sf)) push('post', '', { needsApi: true, note: 'story_fbid no formato pfbid: precisa da API' })
    if (isNum(q.get('id')) && !out.some((o) => o.type === 'profile')) push('profile', q.get('id'), { note: 'autor do post' })
  }
  if (q.get('fbid')) {
    if (isNum(q.get('fbid'))) push('photo', q.get('fbid'))
    else if (/^pfbid/i.test(q.get('fbid'))) push('photo', '', { needsApi: true, note: 'fbid no formato pfbid: precisa da API' })
  }
  const set = q.get('set')
  if (set) { const m = set.match(/^a\.(\d+)/); if (m) push('album', m[1]) }
  if ((first === 'watch' || first === 'video.php') && isNum(q.get('v'))) push('video', q.get('v'))
  if (first === 'watch' && seg[1] === 'live' && isNum(q.get('v'))) push('video', q.get('v'))

  if (first === 'groups' && seg[1]) {
    const g = seg[1]
    if (isNum(g)) push('group', g)
    else push('group', '', { note: `grupo com apelido “${g}”: o ID não está no link` })
    const pi = seg.findIndex((x) => x === 'posts' || x === 'permalink')
    if (pi > 0 && seg[pi + 1]) {
      if (isNum(seg[pi + 1])) push('post', seg[pi + 1], { note: 'post de grupo' })
      else if (/^pfbid/i.test(seg[pi + 1])) push('post', '', { needsApi: true, note: 'post de grupo no formato pfbid: precisa da API' })
    }
    return out
  }
  if (first === 'events' && isNum(seg[1])) { push('event', seg[1]); return out }
  if ((first === 'reel' || first === 'reels') && isNum(seg[1])) { push('reel', seg[1]); return out }
  if (first === 'share') { push('unknown', '', { note: 'link de compartilhamento: abra no navegador e cole o link final' }); return out }
  if (first === 'pages' && seg.length >= 3 && isNum(seg[seg.length - 1])) { push('page', seg[seg.length - 1]); return out }
  if (first === 'pg' && seg[1]) { if (isNum(seg[1])) push('page', seg[1]); else push('username', '', { username: seg[1], needsApi: true, resolvable: true, note: `Página “${seg[1]}”: só a API resolve` }); return out }

  if (seg.length && !RESERVED.has(first) && first !== 'profile.php') {
    const owner = seg[0]
    const ownerNum = isNum(owner)
    const pi = seg.findIndex((x) => x === 'posts' || x === 'videos' || x === 'photos' || x === 'reels')
    if (pi > 0 && seg[pi + 1]) {
      const kind = seg[pi] === 'posts' ? 'post' : seg[pi] === 'videos' ? 'video' : seg[pi] === 'reels' ? 'reel' : 'photo'
      const v = seg[pi + 1]
      // /pagina/photos/a.123/456
      const photoId = seg[pi] === 'photos' ? seg.slice(pi + 1).find(isNum) : null
      if (photoId) push('photo', photoId)
      else if (isNum(v)) push(kind, ownerNum && kind === 'post' ? `${owner}_${v}` : v, ownerNum && kind === 'post' ? { note: `autor ${owner} · post ${v}` } : {})
      else if (/^pfbid/i.test(v)) push(kind, '', { needsApi: true, note: `${TYPES[kind]} no formato pfbid: precisa da API (GET /{página}/posts traz o ID numérico)` })
    }
    if (ownerNum) push('profile', owner, { note: 'ID numérico já está no link' })
    else {
      const m = owner.match(/-(\d{6,})$/)
      if (m) push('page', m[1], { note: 'ID no fim do endereço antigo da Página' })
      else if (seg.length === 1 || pi > 0) push('username', '', { username: owner, needsApi: true, resolvable: true, note: `nome de usuário “${owner}”: só a API resolve (apenas Páginas)` })
    }
  }

  if (!out.length) {
    const any = s.match(/\b\d{8,}\b/)
    push(any ? 'number' : 'unknown', any ? any[0] : '', { note: any ? 'número longo encontrado no link: confira o tipo' : 'formato de link não reconhecido' })
  }
  return out
}

/** Analisa um texto com várias linhas. Cada achado traz `source` (a linha original) e `line` (nº da linha). */
export function parseText(text, { dedupe = true } = {}) {
  const lines = String(text ?? '').split(/\r?\n/)
  const out = []
  const seen = new Set()
  let dupes = 0
  lines.forEach((ln, i) => {
    for (const r of parseLine(ln)) {
      const key = r.id ? `${r.type}|${r.id}` : r.username ? `u|${r.username.toLowerCase()}` : null
      if (dedupe && key) { if (seen.has(key)) { dupes++; continue } seen.add(key) }
      out.push({ ...r, source: ln.trim(), line: i + 1 })
    }
  })
  return { rows: out, dupes }
}

/** Linhas para CSV. */
export const toCsvRows = (rows) => rows.map((r) => ({ tipo: r.label, id: r.id, origem: r.source, observacao: r.note }))
