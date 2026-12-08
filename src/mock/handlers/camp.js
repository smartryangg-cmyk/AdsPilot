// Modo demonstração: campanhas, conjuntos e anúncios (insights por período, cópias, exclusão).
// Rotas de base.js já existentes e NÃO repetidas aqui: GET act/campaigns, GET act/adsets,
// GET campaign/adsets, GET adset/ads e POST {campaign|adset|ad} (atualização de status/orçamento).

const day = (d) => d.toISOString().slice(0, 10)
const daysAgo = (n) => new Date(Date.now() - n * 86400e3)

export function extend(db) {
  const created = { c_1: 60, c_2: 120, c_3: 200, c_4: 90, c_5: 30, c_6: 400, c_7: 45 }
  for (const c of db.all('campaign')) {
    c.buying_type ||= 'AUCTION'
    c.special_ad_categories ||= []
    c.bid_strategy ||= 'LOWEST_COST_WITHOUT_CAP'
    c.created_time ||= daysAgo(created[c.id] ?? 10).toISOString()
    c.start_time ||= daysAgo((created[c.id] ?? 10) - 1).toISOString()
  }
  // conjunto com término e limite de lance, para as colunas de agenda e lance terem conteúdo
  const extra = {
    as_1: { bid_strategy: 'LOWEST_COST_WITHOUT_CAP' },
    as_2: { bid_strategy: 'COST_CAP', bid_amount: '2500' },
    as_4: { bid_strategy: 'LOWEST_COST_WITHOUT_CAP', end_time: new Date(Date.now() + 20 * 86400e3).toISOString() },
    as_5: { bid_strategy: 'LOWEST_COST_WITHOUT_CAP' },
  }
  for (const s of db.all('adset')) {
    const camp = db.get(s.campaign_id)
    Object.assign(s, { billing_event: 'IMPRESSIONS', account_id: camp?.account_id, ...(extra[s.id] || {}) })
    s.created_time ||= camp?.created_time
    s.start_time ||= camp?.start_time
  }
  for (const a of db.all('ad')) {
    const set = db.get(a.adset_id)
    a.campaign_id ||= set?.campaign_id
    a.account_id ||= db.get(a.campaign_id)?.account_id
    a.creative ||= { id: `cr_${a.id.replace('ad_', '')}` }
    a.created_time ||= set?.created_time
  }
}

// ----- Insights de mentira: derivados dos números semeados (que valem como "últimos 7 dias") -----
const FACTOR = { today: 0.13, yesterday: 0.15, last_7d: 1, last_14d: 1.92, last_30d: 4.05, this_month: 1.1, last_month: 4.2, maximum: 9.6 }
const hash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h }
const r2 = (v) => Math.round(v * 100) / 100

function range(preset) {
  const now = new Date()
  if (preset === 'today') return [day(now), day(now)]
  if (preset === 'yesterday') return [day(daysAgo(1)), day(daysAgo(1))]
  if (preset === 'this_month') return [day(new Date(now.getFullYear(), now.getMonth(), 1)), day(now)]
  if (preset === 'last_month') return [day(new Date(now.getFullYear(), now.getMonth() - 1, 1)), day(new Date(now.getFullYear(), now.getMonth(), 0))]
  const n = { last_7d: 7, last_14d: 14, last_30d: 30, maximum: 400 }[preset] || 7
  return [day(daysAgo(n)), day(daysAgo(1))]
}

function insightRow(db, node, preset) {
  const base = node.insights?.data?.[0]
  if (!base) return null // sem veiculação: a API não devolve linha
  if (preset === 'today' && node.effective_status !== 'ACTIVE') return null
  const jitter = 1 + ((hash(node.id + preset) % 11) - 5) / 100
  const k = (FACTOR[preset] ?? 1) * (preset === 'last_7d' ? 1 : jitter)
  const spend = r2(Number(base.spend) * k)
  const impressions = Math.round(Number(base.impressions) * k)
  const clicks = Math.round(Number(base.clicks) * k)
  const reach = Math.round(impressions / (1.25 + (hash(node.id) % 40) / 100 + Math.log10(1 + k) * 0.6))
  const links = Math.round(clicks * 0.78)
  const actions = (base.actions || []).map((a) => ({ action_type: a.action_type, value: String(Math.round(Number(a.value) * k)) }))
  actions.push({ action_type: 'link_click', value: String(links) }, { action_type: 'landing_page_view', value: String(Math.round(links * 0.82)) }, { action_type: 'post_engagement', value: String(Math.round(clicks * 1.7)) })
  if (/vídeo|ugc|depoimento/i.test(node.name)) actions.push({ action_type: 'video_view', value: String(Math.round(impressions * 0.31)) })
  const purchases = actions.find((a) => a.action_type === 'purchase')
  const action_values = purchases ? [{ action_type: 'purchase', value: String(r2(Number(purchases.value) * 187.4)) }] : []
  const cost_per_action_type = actions.filter((a) => Number(a.value)).map((a) => ({ action_type: a.action_type, value: String(r2(spend / Number(a.value))) }))
  const [date_start, date_stop] = range(preset)
  const camp = node.type === 'campaign' ? node : db.get(node.campaign_id)
  return {
    account_id: String(camp?.account_id || '').replace('act_', ''),
    campaign_id: camp?.id, adset_id: node.type === 'adset' ? node.id : node.adset_id, ad_id: node.type === 'ad' ? node.id : undefined,
    spend: spend.toFixed(2), impressions: String(impressions), reach: String(reach), frequency: (impressions / Math.max(1, reach)).toFixed(6),
    clicks: String(clicks), inline_link_clicks: String(links),
    ctr: impressions ? ((clicks / impressions) * 100).toFixed(6) : '0', cpc: clicks ? (spend / clicks).toFixed(6) : undefined, cpm: impressions ? ((spend / impressions) * 1000).toFixed(6) : undefined,
    actions, action_values, cost_per_action_type,
    purchase_roas: purchases && spend ? [{ action_type: 'omni_purchase', value: (Number(action_values[0].value) / spend).toFixed(6) }] : undefined,
    date_start, date_stop,
  }
}

export function register(on, GraphError) {
  const PRESETS = Object.keys(FACTOR)
  const presetOf = (params) => {
    const p = params.date_preset || (params.time_range ? 'last_7d' : 'last_30d')
    if (!PRESETS.includes(p)) throw new GraphError(`(#100) date_preset deve ser um destes: ${PRESETS.join(', ')}`, 100)
    return p
  }
  const campsOf = (db, act) => db.all('campaign', (c) => c.account_id === act.id)
  const setsOf = (db, act) => { const ids = new Set(campsOf(db, act).map((c) => c.id)); return db.all('adset', (s) => ids.has(s.campaign_id)) }
  const adsOf = (db, act) => { const ids = new Set(setsOf(db, act).map((s) => s.id)); return db.all('ad', (a) => ids.has(a.adset_id)) }
  const visible = (n) => n.status !== 'DELETED'

  on('adaccount', 'GET', 'ads', ({ db, node }) => ({ data: adsOf(db, node).filter(visible) }))

  on('adaccount', 'GET', 'insights', ({ db, node, params }) => {
    const preset = presetOf(params)
    const level = params.level || 'account'
    const pick = { campaign: campsOf, adset: setsOf, ad: adsOf }[level]
    if (!pick && level !== 'account') throw new GraphError('(#100) level deve ser account, campaign, adset ou ad', 100)
    if (!pick) {
      const rows = campsOf(db, node).map((c) => insightRow(db, c, preset)).filter(Boolean)
      if (!rows.length) return { data: [] }
      const spend = rows.reduce((t, r) => t + Number(r.spend), 0)
      return { data: [{ account_id: node.account_id, spend: spend.toFixed(2), impressions: String(rows.reduce((t, r) => t + Number(r.impressions), 0)), date_start: rows[0].date_start, date_stop: rows[0].date_stop }] }
    }
    return { data: pick(db, node).filter(visible).map((n) => insightRow(db, n, preset)).filter(Boolean) }
  })

  for (const type of ['campaign', 'adset', 'ad']) {
    on(type, 'GET', 'insights', ({ db, node, params }) => {
      const row = insightRow(db, node, presetOf(params))
      return { data: row ? [row] : [] }
    })
  }

  // ----- exclusão (em cascata, como na API) -----
  const removeTree = (db, node) => {
    if (node.type === 'campaign') for (const s of db.all('adset', (x) => x.campaign_id === node.id)) removeTree(db, s)
    if (node.type === 'adset') for (const a of db.all('ad', (x) => x.adset_id === node.id)) db.remove(a.id)
    db.remove(node.id)
  }
  for (const type of ['campaign', 'adset', 'ad']) on(type, 'DELETE', '', ({ db, node }) => { removeTree(db, node); return { success: true } })

  // ----- cópias: POST /{id}/copies -----
  const accountOf = (db, node) => db.get(node.type === 'campaign' ? node.account_id : node.type === 'adset' ? db.get(node.campaign_id)?.account_id : db.get(db.get(node.adset_id)?.campaign_id)?.account_id)
  const checkAccount = (acc) => {
    if (!acc) return
    if (acc.account_status === 2) throw new GraphError('(#200) Conta desativada: não é possível criar cópias', 200)
    if (acc.account_status === 3) throw new GraphError('(#200) Conta com pagamento pendente: regularize antes de criar cópias', 200)
  }
  const rename = (name, opts, top) => {
    const o = typeof opts === 'string' ? JSON.parse(opts) : opts || {}
    if (o.rename_strategy === 'NO_RENAME') return name
    if (!top && o.rename_strategy !== 'DEEP_RENAME') return name
    return `${name}${o.rename_suffix ?? ' - Cópia'}`
  }
  const bool = (v) => v === true || v === 'true'
  function cloneNode(db, src, prefix, over, params, top) {
    const copy = structuredClone(src)
    delete copy.id; delete copy.insights; delete copy.type
    const status = params.status_option === 'ACTIVE' ? 'ACTIVE' : params.status_option === 'INHERITED_FROM_SOURCE' ? src.status : 'PAUSED'
    return db.add(src.type, { ...copy, ...over, id: db.nextId(prefix), name: rename(src.name, params.rename_options, top), status, effective_status: status, created_time: new Date().toISOString() })
  }
  const validStatus = (params) => {
    if (params.status_option && !['ACTIVE', 'PAUSED', 'INHERITED_FROM_SOURCE'].includes(params.status_option)) throw new GraphError('(#100) status_option inválido', 100)
  }
  function copySet(db, set, over, params, top, deep) {
    const s = cloneNode(db, set, 'as', over, params, top)
    const ids = [s.id]
    if (deep) for (const ad of db.all('ad', (a) => a.adset_id === set.id && a.status !== 'DELETED')) ids.push(cloneNode(db, ad, 'ad', { adset_id: s.id, campaign_id: s.campaign_id }, params, false).id)
    return { s, ids }
  }

  on('campaign', 'POST', 'copies', ({ db, node, params }) => {
    validStatus(params); checkAccount(accountOf(db, node))
    const deep = bool(params.deep_copy)
    const sets = deep ? db.all('adset', (s) => s.campaign_id === node.id && s.status !== 'DELETED') : []
    const total = 1 + sets.length + sets.reduce((t, s) => t + db.all('ad', (a) => a.adset_id === s.id).length, 0)
    if (total > 51) throw new GraphError('(#100) Cópia síncrona limitada a 51 objetos; use cópia assíncrona', 100)
    const c = cloneNode(db, node, 'c', {}, params, true)
    const ids = [c.id]
    for (const s of sets) ids.push(...copySet(db, s, { campaign_id: c.id, account_id: c.account_id }, params, false, true).ids)
    return { copied_campaign_id: c.id, ad_object_ids: [{ ad_object_type: 'campaign', source_id: node.id, copied_id: c.id }], copied_ids: ids }
  })

  on('adset', 'POST', 'copies', ({ db, node, params }) => {
    validStatus(params); checkAccount(accountOf(db, node))
    let campaignId = node.campaign_id
    if (params.campaign_id) {
      const target = db.get(params.campaign_id)
      if (!target || target.type !== 'campaign') throw new GraphError(`(#100) Campanha ${params.campaign_id} não encontrada`, 100)
      if (target.account_id !== db.get(node.campaign_id)?.account_id) throw new GraphError('(#100) A campanha de destino é de outra conta de anúncio', 100)
      campaignId = target.id
    }
    const { s } = copySet(db, node, { campaign_id: campaignId }, params, true, bool(params.deep_copy))
    return { copied_adset_id: s.id }
  })

  on('ad', 'POST', 'copies', ({ db, node, params }) => {
    validStatus(params); checkAccount(accountOf(db, node))
    let set = db.get(node.adset_id)
    if (params.adset_id) {
      const target = db.get(params.adset_id)
      if (!target || target.type !== 'adset') throw new GraphError(`(#100) Conjunto ${params.adset_id} não encontrado`, 100)
      if (db.get(target.campaign_id)?.account_id !== db.get(set?.campaign_id)?.account_id) throw new GraphError('(#100) O conjunto de destino é de outra conta de anúncio', 100)
      set = target
    }
    const a = cloneNode(db, node, 'ad', { adset_id: set.id, campaign_id: set.campaign_id }, params, true)
    return { copied_ad_id: a.id }
  })
}
