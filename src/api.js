// Métodos nomeados usados pelas telas iniciais, todos em cima do cliente único (src/api/client.js).
import { createApi } from './api/client.js'
export { loadSettings, saveSettings, defaultSettings, createApi, ApiError } from './api/client.js'

const INSIGHT = 'spend,impressions,clicks,ctr,cpc,cpm,actions'

export function createClient(settings) {
  const api = createApi(settings)
  const t = (page) => ({ token: page?.access_token })
  return {
    ...api,
    me: () => api.get('me', { fields: 'id,name' }),

    adAccounts: () =>
      api.list('me/adaccounts', {
        fields:
          'id,account_id,name,account_status,disable_reason,currency,timezone_name,amount_spent,balance,spend_cap,business{id,name},funding_source_details',
      }),

    campaigns: (actId, preset = 'last_7d') =>
      api.list(`${actId}/campaigns`, {
        fields: `id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    adsets: (campaignId, preset = 'last_7d') =>
      api.list(`${campaignId}/adsets`, {
        fields: `id,name,status,effective_status,daily_budget,lifetime_budget,optimization_goal,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    ads: (adsetId, preset = 'last_7d') =>
      api.list(`${adsetId}/ads`, {
        fields: `id,name,status,effective_status,insights.date_preset(${preset}){${INSIGHT}}`,
      }),
    setStatus: (id, status) => api.post(id, { status }),
    setBudget: (id, daily_budget) => api.post(id, { daily_budget }),

    pixels: (actId) =>
      api.list(`${actId}/adspixels`, { fields: 'id,name,last_fired_time,is_unavailable,creation_time,owner_business{name}' }),
    pixelStats: (pixelId) => api.get(`${pixelId}/stats`, { aggregation: 'event' }).then((j) => j.data || []),

    businesses: () =>
      api.list('me/businesses', {
        fields: 'id,name,verification_status,created_time,owned_ad_accounts.limit(0).summary(true),owned_pages.limit(0).summary(true)',
      }),
    businessUsers: (bmId) => api.list(`${bmId}/business_users`, { fields: 'id,name,email,role' }),

    pages: () => api.list('me/accounts', { fields: 'id,name,category,fan_count,followers_count,access_token,picture{url},link' }),
    pagePosts: (page) =>
      api.list(`${page.id}/posts`, { fields: 'id,message,created_time,permalink_url,comments.limit(0).summary(true),reactions.limit(0).summary(true)' }, { max: 50, ...t(page) }),
    publishPost: (page, { message, link, scheduled }) =>
      api.post(`${page.id}/feed`, scheduled
        ? { message, link, published: false, scheduled_publish_time: Math.floor(new Date(scheduled).getTime() / 1000) }
        : { message, link }, t(page)),
    postComments: (page, postId) =>
      api.list(`${postId}/comments`, { fields: 'id,message,from,created_time,comment_count', filter: 'toplevel' }, { max: 200, ...t(page) }),
    replyComment: (page, commentId, message) => api.post(`${commentId}/comments`, { message }, t(page)),
    conversations: (page) =>
      api.list(`${page.id}/conversations`, { fields: 'id,updated_time,snippet,unread_count,participants', platform: 'messenger' }, { max: 100, ...t(page) }),
    messages: (page, convId) => api.list(`${convId}/messages`, { fields: 'id,message,from,created_time' }, { max: 50, ...t(page) }),
    sendMessage: (page, psid, text) =>
      api.post(`${page.id}/messages`, { recipient: { id: psid }, messaging_type: 'RESPONSE', message: { text } }, t(page)),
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
