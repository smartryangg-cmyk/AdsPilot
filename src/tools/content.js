// Biblioteca de conteúdo (local): formato dos itens, importação/exportação e sorteio para publicar.
import { spin } from './spintax.js'

export const LIB_KEY = 'adspilot.library'
export const LIB_FORMAT = 'adspilot.library.v1'

export const seedLibrary = [
  { id: 'lib_1', title: 'Promo frete grátis', tags: ['promoção'], text: '{Frete grátis|Entrega grátis} em todo o site acima de R$199 até domingo! 🚚', variations: ['Só até domingo: frete grátis nas compras acima de R$199 🚚'], link: '' },
  { id: 'lib_2', title: 'Chamada para aula', tags: ['lançamento'], text: 'Hoje às 20h tem aula ao vivo e gratuita. {Ative o lembrete|Salve na agenda}!', variations: [], link: '' },
]

const uid = () => `lib_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
export const splitTags = (s) => [...new Set(String(s || '').split(',').map((t) => t.trim()).filter(Boolean))]

/** Normaliza um item (aceita o formato antigo com `tag` única). Devolve null se não tiver texto. */
export function normalizeItem(it) {
  if (!it || typeof it !== 'object') return null
  const text = String(it.text ?? '').trim()
  const variations = (Array.isArray(it.variations) ? it.variations : []).map((v) => String(v ?? '').trim()).filter(Boolean)
  if (!text && !variations.length) return null
  const tags = Array.isArray(it.tags) ? splitTags(it.tags.join(',')) : splitTags(it.tag)
  return {
    id: it.id != null && it.id !== '' ? String(it.id) : uid(),
    title: String(it.title ?? '').trim(),
    text,
    link: String(it.link ?? '').trim(),
    tags,
    variations,
    updated: it.updated || new Date().toISOString(),
  }
}

export const normalizeLibrary = (list) => (Array.isArray(list) ? list.map(normalizeItem).filter(Boolean) : [])

export const exportLibrary = (items) => ({ format: LIB_FORMAT, exported: new Date().toISOString(), items: normalizeLibrary(items) })

/**
 * Lê o JSON importado (objeto exportado ou lista pura) e junta com os itens atuais.
 * Itens com o mesmo id recebem id novo (nunca sobrescreve). Devolve { items, added, skipped }.
 */
export function importLibrary(current, data) {
  const raw = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null
  if (!raw) throw new Error('Arquivo não é uma biblioteca do AdsPilot (esperava uma lista de itens)')
  const have = new Set(current.map((i) => String(i.id)))
  const added = []
  let skipped = 0
  for (const r of raw) {
    const it = normalizeItem(r)
    if (!it) { skipped++; continue }
    if (have.has(it.id)) it.id = uid()
    have.add(it.id)
    added.push(it)
  }
  return { items: [...added, ...current], added: added.length, skipped }
}

export const duplicateItem = (it) => ({ ...it, id: uid(), title: `${it.title || 'Sem título'} (cópia)`, updated: new Date().toISOString() })

/** Sorteia o texto final: escolhe entre o texto principal e as variações, e resolve o spintax. */
export function pickContent(item, rand = Math.random) {
  const options = [item.text, ...(item.variations || [])].filter((t) => t && t.trim())
  if (!options.length) return ''
  const base = options[Math.min(options.length - 1, Math.floor(rand() * options.length))]
  return spin(base, rand)
}

export function filterLibrary(items, { q = '', tag = '' } = {}) {
  const n = (s) => String(s || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '')
  const qq = n(q)
  return items.filter((i) => (!tag || i.tags.includes(tag)) && (!qq || n([i.title, i.text, i.link, ...i.variations, ...i.tags].join(' ')).includes(qq)))
}
