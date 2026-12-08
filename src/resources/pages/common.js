// Apoio do módulo de Páginas: token da Página fora das linhas, papéis, datas e campos.
import { fatal } from '../shared.js'

// Token de Página: guardado só em memória, neste módulo. As linhas nunca carregam
// access_token (assim a grade pode ir para o cache do modo real sem vazar token).
const tokens = new Map()
export function rememberTokens(pages) {
  for (const p of pages || []) if (p?.id && p.access_token) tokens.set(String(p.id), p.access_token)
}
export async function pageToken(api, pageId, signal) {
  const id = String(pageId)
  if (!tokens.has(id)) rememberTokens(await api.list('me/accounts', { fields: 'id,access_token' }, { signal }))
  const t = tokens.get(id)
  if (!t) throw fatal('Sem token desta Página: seu usuário não tem mais acesso a ela')
  return t
}
// opções de chamada com o token da Página: api.get(path, params, await asPage(ctx, pageId))
export const asPage = async (ctx, pageId) => ({ token: await pageToken(ctx.api, pageId, ctx.signal), signal: ctx.signal })
export const forgetTokens = () => tokens.clear()

// "id,name,business{id,name},reactions.summary(true)" -> ['id','name','business','reactions']
export function topFields(fields) {
  const out = []
  let depth = 0
  let cur = ''
  for (const ch of String(fields)) {
    if (ch === '{' || ch === '(') depth++
    if (ch === '}' || ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue }
    cur += ch
  }
  if (cur) out.push(cur)
  return out.map((f) => f.trim().split(/[{.(]/)[0]).filter(Boolean)
}
// só os campos pedidos (e nunca o token)
export function pickFields(obj, fields) {
  const out = {}
  for (const k of topFields(fields)) if (k !== 'access_token' && obj?.[k] !== undefined) out[k] = obj[k]
  return out
}

// tarefas oficiais de Página (Pages API / assigned_users)
export const PAGE_ROLES = {
  admin: { label: 'Controle total', tasks: ['MANAGE', 'CREATE_CONTENT', 'MODERATE', 'MESSAGING', 'ADVERTISE', 'ANALYZE'] },
  editor: { label: 'Editor', tasks: ['CREATE_CONTENT', 'MODERATE', 'MESSAGING', 'ADVERTISE', 'ANALYZE'] },
  moderator: { label: 'Moderador', tasks: ['MODERATE', 'MESSAGING', 'ADVERTISE', 'ANALYZE'] },
  advertiser: { label: 'Anunciante', tasks: ['ADVERTISE', 'ANALYZE'] },
  analyst: { label: 'Analista', tasks: ['ANALYZE'] },
}
export const PAGE_ROLE_OPTIONS = Object.entries(PAGE_ROLES).map(([value, r]) => ({ value, label: r.label }))
export function pageRole(tasks = []) {
  if (!tasks?.length) return ''
  if (tasks.includes('MANAGE')) return 'Controle total'
  if (tasks.includes('CREATE_CONTENT')) return 'Editor'
  if (tasks.includes('MODERATE')) return 'Moderador'
  if (tasks.includes('ADVERTISE')) return 'Anunciante'
  if (tasks.includes('ANALYZE')) return 'Analista'
  return tasks.join(', ')
}
export const TASK_LABEL = { MANAGE: 'Gerenciar', CREATE_CONTENT: 'Criar conteúdo', MODERATE: 'Moderar', MESSAGING: 'Mensagens', ADVERTISE: 'Anunciar', ANALYZE: 'Analisar' }

// datas: a API devolve ISO ou segundos Unix (scheduled_publish_time)
export function toDate(v) {
  if (v === null || v === undefined || v === '') return null
  const d = typeof v === 'number' || /^\d+$/.test(String(v)) ? new Date(Number(v) * 1000) : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}
export const toIso = (v) => toDate(v)?.toISOString() ?? null
export const fmtWhen = (v) => {
  const d = toDate(v)
  return d ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
}

// "dd/mm/aaaa hh:mm" ou "aaaa-mm-dd hh:mm" (hora local) -> Date | null
export function parseWhen(text) {
  const s = String(text || '').trim()
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/)
  if (m) return valid(new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]), +m[2], +m[1])
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})$/)
  if (m) return valid(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), +m[2], +m[3])
  return null
}
const valid = (d, month, day) => (d.getMonth() + 1 === month && d.getDate() === day ? d : null)

// janela aceita pela Meta para agendar: ~10 minutos a 30 dias à frente — verificar em conta real
export const SCHEDULE_MIN_MS = 10 * 60e3
export const SCHEDULE_MAX_MS = 30 * 24 * 3600e3
export function scheduleError(date, now = Date.now()) {
  if (!date) return 'Data inválida (use dd/mm/aaaa hh:mm)'
  const diff = date.getTime() - now
  if (diff < SCHEDULE_MIN_MS) return `Horário ${fmtWhen(date.toISOString())} precisa ser pelo menos 10 minutos à frente`
  if (diff > SCHEDULE_MAX_MS) return `Horário ${fmtWhen(date.toISOString())} passa do limite de 30 dias`
  return null
}
export const unix = (date) => Math.floor(date.getTime() / 1000)

// roda uma ação para cada item, sem parar no primeiro erro
export async function each(ctx, items, fn, label = (i) => i.name || i.id || i) {
  let ok = 0
  const fail = []
  for (const item of items) {
    if (ctx.signal.aborted) break
    try { await fn(item); ok++; ctx.log(`${label(item)}: feito`) } catch (e) { fail.push(`${label(item)}: ${e.message}`); ctx.log(`${label(item)}: ${e.message}`) }
  }
  return { ok, fail }
}
export const finish = (res, okText, extra = {}) => {
  if (res.fail.length && !res.ok) throw fatal(res.fail[0])
  if (res.fail.length) throw fatal(`${okText(res.ok)}, ${res.fail.length} falha(s). Primeira: ${res.fail[0]}`)
  return { message: okText(res.ok), ...extra }
}
