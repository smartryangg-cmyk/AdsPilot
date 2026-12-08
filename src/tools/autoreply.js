// Regras de resposta automática (comentários das próprias Páginas). Funções puras.
import { spin, fillVars } from './spintax.js'

export const norm = (s) => String(s || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '')
export const keywordsOf = (s) => String(s || '').split(',').map((k) => norm(k.trim())).filter(Boolean)

export const seedRules = [
  { id: 'r1', keywords: 'preço, valor, quanto', mode: 'any', exclude: '', reply: '{Oi|Olá} {nome}! Te mandamos os valores por mensagem 😉', on: true },
  { id: 'r2', keywords: 'frete, entrega', mode: 'any', exclude: '', reply: '{nome}, o frete é grátis acima de R$199. Para outros valores, chama a gente no direct!', on: true },
  { id: 'r3', keywords: 'link, como agendar, como comprar', mode: 'any', exclude: '', reply: 'Oi {nome}, o link está na bio da página 🙌', on: true },
]

/** Normaliza regras salvas no formato antigo. */
export const normalizeRules = (rules) => (Array.isArray(rules) ? rules : []).map((r, i) => ({
  id: String(r.id ?? `r${i + 1}`), keywords: r.keywords || '', mode: r.mode === 'all' ? 'all' : 'any', exclude: r.exclude || '', reply: r.reply || '', on: r.on !== false,
}))

/** A regra casa com o texto? contém qualquer/todas as palavras e nenhuma das excluídas. Regra sem palavras casa com tudo. */
export function ruleMatches(rule, text) {
  if (!rule || rule.on === false || !String(rule.reply || '').trim()) return false
  const t = norm(text)
  const keys = keywordsOf(rule.keywords)
  const ex = keywordsOf(rule.exclude)
  if (ex.some((k) => t.includes(k))) return false
  if (!keys.length) return true
  return rule.mode === 'all' ? keys.every((k) => t.includes(k)) : keys.some((k) => t.includes(k))
}

/** Primeira regra (na ordem) que casa. */
export const findRule = (rules, text) => rules.find((r) => ruleMatches(r, text)) || null

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || ''

/** Monta a resposta: sorteia o spintax e troca {nome}. */
export const buildReply = (rule, comment, rand = Math.random) => fillVars(spin(rule.reply, rand), { nome: firstName(comment?.from?.name) }).replace(/^\s*,\s*/, '').trim()

/**
 * Plano do que será respondido.
 * comments: [{ id, message, from, parent_id?, answeredByPage? }]
 * Pula: comentários da própria Página, já respondidos (histórico local), respondidos pela Página (se onlyUnanswered),
 * respostas (2º nível) se onlyTopLevel. Respeita `limit`.
 * Devolve { items: [{ comment, rule, reply }], skipped: { own, history, answered, nested, noRule, overLimit } }
 */
export function planReplies(comments, { rules, pageId, done = [], onlyTopLevel = true, limit = 20, rand = Math.random } = {}) {
  const doneSet = new Set(done.map((d) => (typeof d === 'string' ? d : d.id)))
  const skipped = { own: 0, history: 0, answered: 0, nested: 0, noRule: 0, overLimit: 0 }
  const items = []
  const max = Math.max(0, Number(limit) || 0) || Infinity
  for (const c of comments) {
    if (c.from?.id && c.from.id === pageId) { skipped.own++; continue }
    if (doneSet.has(c.id)) { skipped.history++; continue }
    if (onlyTopLevel && c.parent_id) { skipped.nested++; continue }
    if (onlyTopLevel && c.answeredByPage) { skipped.answered++; continue }
    const rule = findRule(rules, c.message || '')
    if (!rule) { skipped.noRule++; continue }
    if (items.length >= max) { skipped.overLimit++; continue }
    items.push({ comment: c, rule, reply: buildReply(rule, c, rand) })
  }
  return { items, skipped }
}
