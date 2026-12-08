// Leituras do módulo de Páginas (Graph API oficial).
import { soft } from '../shared.js'
import { pickFields, toIso } from './common.js'

// me/accounts traz o token de cada Página; ele vai para o mapa em memória, nunca para a linha
export const PAGE_FIELDS = 'id,name,access_token,tasks,category,fan_count,followers_count,is_published,verification_status,business{id,name},instagram_business_account{id,username},link,username,phone,website,emails,about,description'
export const POST_FIELDS = 'id,message,created_time,scheduled_publish_time,is_published,is_hidden,status_type,permalink_url,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)'
// métricas de 28 dias: page_impressions_unique foi descontinuada em 2026; a substituta de alcance é
// page_total_media_view_unique — verificar em conta real (nomes de métricas de Página mudam com frequência)
export const INSIGHT_METRICS = { reach: 'page_total_media_view_unique', engagement: 'page_post_engagements' }

export const shapePage = (p) => pickFields(p, PAGE_FIELDS)

// pessoas do BM (token de usuário, business_management) e BMs parceiros
export async function loadAccess(api, page, opt) {
  const [people, partners] = await Promise.all([
    page.business?.id ? soft(api.list(`${page.id}/assigned_users`, { business: page.business.id, fields: 'id,name,tasks' }, { signal: opt.signal }), null) : Promise.resolve([]),
    soft(api.list(`${page.id}/agencies`, { fields: 'id,name,permitted_tasks' }, opt), null), // verificar em conta real
  ])
  return { people, partners }
}

// mensagens não lidas (soma das conversas) e data do último post
export async function loadActivity(api, page, opt) {
  const [convs, last] = await Promise.all([
    soft(api.list(`${page.id}/conversations`, { platform: 'messenger', fields: 'unread_count' }, { ...opt, max: 500 }), null),
    soft(api.list(`${page.id}/published_posts`, { fields: 'id,created_time', limit: 1 }, { ...opt, max: 1 }), null),
  ])
  return {
    unread: convs ? convs.reduce((n, c) => n + Number(c.unread_count || 0), 0) : null,
    last_post: last ? (last[0]?.created_time ?? null) : null,
  }
}

export async function loadInsights(api, page, opt) {
  const r = await api.get(`${page.id}/insights`, { metric: Object.values(INSIGHT_METRICS).join(','), period: 'days_28' }, opt)
  const val = (name) => {
    const m = (r.data || []).find((x) => x.name === name)
    const v = m?.values?.at(-1)?.value
    return v === undefined || v === null ? null : Number(v)
  }
  return { reach_28d: val(INSIGHT_METRICS.reach), engagement_28d: val(INSIGHT_METRICS.engagement) }
}

export async function loadWebhooks(api, page, opt) {
  const apps = await api.list(`${page.id}/subscribed_apps`, {}, opt)
  return apps.map((a) => ({ id: a.id, name: `${a.name || a.id}${a.subscribed_fields?.length ? ` (${a.subscribed_fields.join(', ')})` : ''}` }))
}

// linha da aba Posts
export function shapePost(p, page) {
  const row = pickFields(p, POST_FIELDS)
  row.page_id = page.id
  row.page_name = page.name
  if (row.is_published === undefined) row.is_published = !row.scheduled_publish_time
  if (row.scheduled_publish_time) row.scheduled_publish_time = toIso(row.scheduled_publish_time)
  return row
}
