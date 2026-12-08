// Camada de acesso à Graph API / Marketing API oficial da Meta.
// Em modo demonstração, devolve dados fictícios de ./mock.js.
import * as mock from './mock.js'

const SETTINGS_KEY = 'adspilot.settings'

export const defaultSettings = { token: '', version: 'v26.0', demo: true }

export function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { ...defaultSettings }
  }
}

export function saveSettings(s) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}

const delay = (v) => new Promise((r) => setTimeout(() => r(structuredClone(v)), 250))

export function createClient(settings) {
  const base = `https://graph.facebook.com/${settings.version}`

  async function call(path, { method = 'GET', params = {}, token } = {}) {
    const url = new URL(`${base}/${path.replace(/^\//, '')}`)
    const body = new URLSearchParams()
    const all = { ...params, access_token: token || settings.token }
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined || v === null || v === '') continue
      const val = typeof v === 'object' ? JSON.stringify(v) : String(v)
      method === 'GET' ? url.searchParams.set(k, val) : body.set(k, val)
    }
    const res = await fetch(url, method === 'GET' ? {} : { method, body })
    const json = await res.json()
    if (json.error) throw new Error(`${json.error.message} (código ${json.error.code})`)
    return json
  }

  // percorre a paginação até `max` itens
  async function list(path, params, max = 500, token) {
    let out = []
    let json = await call(path, { params: { limit: 100, ...params }, token })
    out = out.concat(json.data || [])
    while (json.paging?.next && out.length < max) {
      json = await (await fetch(json.paging.next)).json()
      if (json.error) throw new Error(json.error.message)
      out = out.concat(json.data || [])
    }
    return out
  }

  if (settings.demo) return demoClient()

  const INSIGHT = 'spend,impressions,clicks,ctr,cpc,cpm,actions'
  return {
    demo: false,
    me: () => call('me', { params: { fields: 'id,name' } }),

    adAccounts: () =>
      list('me/adaccounts', {
        fields:
          'id,account_id,name,account_status,disable_reason,currency,timezone_name,amount_spent,balance,spend_cap,business{id,name},funding_source_details',
      }),

    campaigns: (actId, preset = 'last_7d') =>
      list(`${actId}/campaigns`, {
        fields: `id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    adsets: (campaignId, preset = 'last_7d') =>
      list(`${campaignId}/adsets`, {
        fields: `id,name,status,effective_status,daily_budget,lifetime_budget,optimization_goal,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    ads: (adsetId, preset = 'last_7d') =>
      list(`${adsetId}/ads`, {
        fields: `id,name,status,effective_status,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    setStatus: (id, status) => call(id, { method: 'POST', params: { status } }),
    setBudget: (id, daily_budget) => call(id, { method: 'POST', params: { daily_budget } }),

    pixels: (actId) =>
      list(`${actId}/adspixels`, { fields: 'id,name,last_fired_time,is_unavailable,creation_time,owner_business{name}' }),
    pixelStats: (pixelId) =>
      call(`${pixelId}/stats`, { params: { aggregation: 'event' } }).then((j) => j.data || []),

    businesses: () =>
      list('me/businesses', {
        fields: 'id,name,verification_status,created_time,owned_ad_accounts.limit(0).summary(true),owned_pages.limit(0).summary(true)',
      }),
    businessUsers: (bmId) => list(`${bmId}/business_users`, { fields: 'id,name,email,role' }),

    pages: () => list('me/accounts', { fields: 'id,name,category,fan_count,followers_count,access_token,picture{url},link' }),
    pagePosts: (page) =>
      list(`${page.id}/posts`, { fields: 'id,message,created_time,permalink_url,comments.limit(0).summary(true),reactions.limit(0).summary(true)' }, 50, page.access_token),
    publishPost: (page, { message, link, scheduled }) =>
      call(`${page.id}/feed`, {
        method: 'POST',
        token: page.access_token,
        params: scheduled
          ? { message, link, published: false, scheduled_publish_time: Math.floor(new Date(scheduled).getTime() / 1000) }
          : { message, link },
      }),
    postComments: (page, postId) =>
      list(`${postId}/comments`, { fields: 'id,message,from,created_time,comment_count', filter: 'toplevel' }, 200, page.access_token),
    replyComment: (page, commentId, message) =>
      call(`${commentId}/comments`, { method: 'POST', token: page.access_token, params: { message } }),
    conversations: (page) =>
      list(`${page.id}/conversations`, { fields: 'id,updated_time,snippet,unread_count,participants', platform: 'messenger' }, 100, page.access_token),
    messages: (page, convId) =>
      list(`${convId}/messages`, { fields: 'id,message,from,created_time' }, 50, page.access_token),
    sendMessage: (page, psid, text) =>
      call(`${page.id}/messages`, {
        method: 'POST',
        token: page.access_token,
        params: { recipient: { id: psid }, messaging_type: 'RESPONSE', message: { text } },
      }),
  }
}

function demoClient() {
  return {
    demo: true,
    me: () => delay({ id: '100000000000001', name: 'Conta demonstração' }),
    adAccounts: () => delay(mock.adAccounts),
    campaigns: (actId) => delay(mock.campaigns.filter((c) => c.account_id === actId)),
    adsets: (cid) => delay(mock.adsets.filter((a) => a.campaign_id === cid)),
    ads: (aid) => delay(mock.ads.filter((a) => a.adset_id === aid)),
    setStatus: (id, status) => {
      for (const arr of [mock.campaigns, mock.adsets, mock.ads]) {
        const it = arr.find((x) => x.id === id)
        if (it) { it.status = status; it.effective_status = status }
      }
      return delay({ success: true })
    },
    setBudget: (id, daily_budget) => {
      for (const arr of [mock.campaigns, mock.adsets]) {
        const it = arr.find((x) => x.id === id)
        if (it) it.daily_budget = String(daily_budget)
      }
      return delay({ success: true })
    },
    pixels: (actId) => delay(mock.pixels.filter((p) => p.account_id === actId)),
    pixelStats: (pid) => delay(mock.pixelStats[pid] || []),
    businesses: () => delay(mock.businesses),
    businessUsers: (bmId) => delay(mock.businessUsers[bmId] || []),
    pages: () => delay(mock.pages),
    pagePosts: (page) => delay(mock.posts.filter((p) => p.page_id === page.id)),
    publishPost: () => delay({ id: 'demo_' + Date.now() }),
    postComments: (_p, postId) => delay(mock.comments.filter((c) => c.post_id === postId)),
    replyComment: (_p, commentId, message) => {
      const c = mock.comments.find((x) => x.id === commentId)
      if (c) c.replied = message
      return delay({ id: 'reply_' + Date.now() })
    },
    conversations: (page) => delay(mock.conversations.filter((c) => c.page_id === page.id)),
    messages: (_p, convId) => delay(mock.messages[convId] || []),
    sendMessage: (_p, _psid, text) => delay({ message_id: 'm_' + Date.now(), text }),
  }
}

// ----- helpers de formatação -----
export const ACCOUNT_STATUS = {
  1: ['Ativa', 'ok'],
  2: ['Desativada', 'bad'],
  3: ['Pagamento pendente', 'warn'],
  7: ['Em revisão de risco', 'warn'],
  8: ['Acerto pendente', 'warn'],
  9: ['Período de carência', 'warn'],
  100: ['Fechamento pendente', 'bad'],
  101: ['Fechada', 'bad'],
}

export const DISABLE_REASON = {
  0: '', 1: 'Integridade de anúncios', 2: 'Revisão de IP', 3: 'Risco de pagamento',
  4: 'Conta cinza', 5: 'Revisão de AFC', 6: 'Integridade do Business', 7: 'Fechamento permanente',
  8: 'Conta de revendedor não usada', 9: 'Conta não usada', 10: 'Política de Business',
}

// valores monetários da Meta vêm na menor unidade (centavos)
export const money = (v, cur = 'BRL') =>
  v === undefined || v === null || v === ''
    ? '—'
    : (Number(v) / 100).toLocaleString('pt-BR', { style: 'currency', currency: cur })

export const num = (v) => (v === undefined || v === null ? '—' : Number(v).toLocaleString('pt-BR'))

export function insight(obj) {
  const i = obj?.insights?.data?.[0] || {}
  const conv = (i.actions || []).find((a) =>
    ['purchase', 'offsite_conversion.fb_pixel_purchase', 'lead', 'onsite_conversion.messaging_conversation_started_7d'].includes(a.action_type),
  )
  const spend = Number(i.spend || 0)
  const results = Number(conv?.value || 0)
  return {
    spend,
    impressions: Number(i.impressions || 0),
    clicks: Number(i.clicks || 0),
    ctr: Number(i.ctr || 0),
    cpc: Number(i.cpc || 0),
    cpm: Number(i.cpm || 0),
    results,
    cpr: results ? spend / results : 0,
    resultType: conv?.action_type,
  }
}

export const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
