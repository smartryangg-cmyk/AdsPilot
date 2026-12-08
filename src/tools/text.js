// Operações puras sobre listas de texto (uma entrada por linha). Nada aqui toca no DOM.

export const splitLines = (t) => (t === '' || t == null ? [] : String(t).split(/\r?\n/))
export const joinLines = (ls) => ls.join('\n')
const low = (s, ic) => (ic ? s.toLocaleLowerCase('pt-BR') : s)
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** "\t" e "\n" digitados viram tabulação e quebra de linha de verdade */
export const unescapeSep = (s) => String(s ?? '').replace(/\\t/g, '\t').replace(/\\n/g, '\n')

/** Remove duplicadas mantendo a 1ª ocorrência. mode 'repeated' devolve só as que se repetem (uma vez cada). */
export function dedupe(lines, { ignoreCase = false, mode = 'unique', trim = false } = {}) {
  const key = (l) => low(trim ? l.trim() : l, ignoreCase)
  const count = new Map()
  for (const l of lines) count.set(key(l), (count.get(key(l)) || 0) + 1)
  const seen = new Set()
  const out = []
  for (const l of lines) {
    const k = key(l)
    if (seen.has(k)) continue
    if (mode === 'repeated' && count.get(k) < 2) continue
    seen.add(k)
    out.push(l)
  }
  return out
}

/** Ordena. numeric usa o primeiro número da linha (linhas sem número vão para o fim). */
export function sortLines(lines, { numeric = false, desc = false, ignoreCase = true } = {}) {
  const num = (l) => { const m = String(l).replace(/\./g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN }
  const coll = new Intl.Collator('pt-BR', { sensitivity: ignoreCase ? 'base' : 'variant', numeric: true })
  const out = [...lines].sort((a, b) => {
    if (numeric) {
      const x = num(a), y = num(b)
      if (Number.isNaN(x) && Number.isNaN(y)) return coll.compare(a, b)
      if (Number.isNaN(x)) return 1
      if (Number.isNaN(y)) return -1
      return x - y
    }
    return coll.compare(a, b)
  })
  if (desc) {
    if (!numeric) return out.reverse()
    const withNum = out.filter((l) => !Number.isNaN(num(l))).reverse()
    return [...withNum, ...out.filter((l) => Number.isNaN(num(l)))]
  }
  return out
}

/** Embaralha (Fisher–Yates). rand injetável para teste. */
export function shuffle(lines, rand = Math.random) {
  const a = [...lines]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const reverseLines = (lines) => [...lines].reverse()
export const trimLines = (lines) => lines.map((l) => l.trim().replace(/[ \t]{2,}/g, ' '))
export const removeEmpty = (lines) => lines.filter((l) => l.trim() !== '')
export const upper = (lines) => lines.map((l) => l.toLocaleUpperCase('pt-BR'))
export const lower = (lines) => lines.map((l) => l.toLocaleLowerCase('pt-BR'))
export const titleCase = (lines) => lines.map((l) => l.toLocaleLowerCase('pt-BR').replace(/(^|[\s\-/(])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('pt-BR')))

/** Prefixo e sufixo em cada linha (linhas vazias ficam vazias se skipEmpty). */
export function addAffix(lines, prefix = '', suffix = '', { skipEmpty = true } = {}) {
  return lines.map((l) => (skipEmpty && !l.trim() ? l : prefix + l + suffix))
}

/** Numera as linhas: "1. texto". Aceita início e modelo com {n}. */
export function numberLines(lines, { start = 1, template = '{n}. ', skipEmpty = true } = {}) {
  let n = Number(start) || 0
  return lines.map((l) => (skipEmpty && !l.trim() ? l : template.replace(/\{n\}/g, String(n++)) + l))
}

/** Localizar e substituir. Lança Error com mensagem amigável se a regex for inválida. */
export function findReplace(text, find, replacement = '', { regex = false, ignoreCase = false } = {}) {
  if (!find) return text
  let re
  try {
    re = new RegExp(regex ? find : escapeRe(find), `g${ignoreCase ? 'i' : ''}`)
  } catch (e) {
    throw new Error(`Expressão regular inválida: ${e.message}`)
  }
  return String(text).replace(re, regex ? unescapeSep(replacement) : () => replacement)
}

/** Conta quantas ocorrências a busca encontra (para mostrar antes de substituir). */
export function countMatches(text, find, opts = {}) {
  if (!find) return 0
  try {
    const re = new RegExp(opts.regex ? find : escapeRe(find), `g${opts.ignoreCase ? 'i' : ''}`)
    return (String(text).match(re) || []).length
  } catch { return 0 }
}

/** palavras-chave separadas por vírgula (ou uma por linha) */
export const parseKeywords = (s) => String(s || '').split(/[,\n]/).map((k) => k.trim()).filter(Boolean)

/**
 * Mantém ('keep') ou remove ('remove') linhas que contêm as palavras-chave.
 * match 'any' = qualquer uma; 'all' = todas. Com regex, cada palavra-chave é uma expressão.
 */
export function filterLines(lines, keywords, { mode = 'keep', match = 'any', ignoreCase = true, regex = false } = {}) {
  const keys = Array.isArray(keywords) ? keywords.filter(Boolean) : parseKeywords(keywords)
  if (!keys.length) return [...lines]
  const tests = keys.map((k) => {
    if (regex) {
      let re
      try { re = new RegExp(k, ignoreCase ? 'i' : '') } catch (e) { throw new Error(`Expressão regular inválida: ${e.message}`) }
      return (l) => re.test(l)
    }
    const kk = low(k, ignoreCase)
    return (l) => low(l, ignoreCase).includes(kk)
  })
  return lines.filter((l) => {
    const hit = match === 'all' ? tests.every((t) => t(l)) : tests.some((t) => t(l))
    return mode === 'keep' ? hit : !hit
  })
}

/** Remove as linhas que aparecem na lista de exclusão (comparação da linha inteira). */
export function excludeList(lines, exclude, { ignoreCase = false, trim = true } = {}) {
  const k = (l) => low(trim ? l.trim() : l, ignoreCase)
  const set = new Set(exclude.map(k))
  return lines.filter((l) => !set.has(k(l)))
}

export const PATTERNS = {
  numbers: { label: 'Números', re: /-?\d+(?:[.,]\d+)*/g },
  ids: { label: 'IDs (act_ e números com 6+ dígitos)', re: /\bact_\d+\b|\b\d{6,}\b/g },
  emails: { label: 'E-mails', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  links: { label: 'Links', re: /\bhttps?:\/\/[^\s"'<>()]+[^\s"'<>().,;:!?]/g },
  phones: { label: 'Telefones', re: /(?<![\d+])(?:\+?\d{1,3}[\s.-]?)?\(?\d{2}\)?[\s.-]?\d{4,5}[\s.-]?\d{4}(?!\d)/g },
  hashtags: { label: 'Hashtags', re: /#[\p{L}\p{N}_]+/gu },
}

/** Extrai tudo o que casa com um padrão conhecido ou uma regex própria. unique remove repetidos. */
export function extract(text, kind, { unique = true, custom = '' } = {}) {
  let re
  if (kind === 'custom') {
    if (!custom) return []
    try { re = new RegExp(custom, 'g') } catch (e) { throw new Error(`Expressão regular inválida: ${e.message}`) }
  } else {
    re = PATTERNS[kind]?.re
    if (!re) throw new Error(`Padrão desconhecido: ${kind}`)
  }
  const found = [...String(text).matchAll(new RegExp(re.source, re.flags))].map((m) => m[0]).filter(Boolean)
  return unique ? [...new Set(found)] : found
}

/** Divide em blocos de N linhas (linhas vazias são descartadas). */
export function chunk(lines, n) {
  const size = Math.max(1, Math.floor(Number(n) || 1))
  const ls = lines.filter((l) => l.trim() !== '')
  const out = []
  for (let i = 0; i < ls.length; i += size) out.push(ls.slice(i, i + size))
  return out
}

/** Junta as linhas em uma só, com separador (aceita \t e \n). */
export const joinWith = (lines, sep = ', ', { skipEmpty = true } = {}) =>
  (skipEmpty ? lines.filter((l) => l.trim() !== '') : lines).join(unescapeSep(sep))

/** Quebra o texto em linhas por um separador. */
export const splitBy = (text, sep = ',', { trim = true } = {}) => {
  const s = unescapeSep(sep)
  if (!s) return splitLines(text)
  const out = String(text).split(s).flatMap((x) => x.split(/\r?\n/))
  return (trim ? out.map((x) => x.trim()) : out).filter((x) => x !== '')
}

/** Separa cada linha pelo delimitador e pega a coluna `pos` (começa em 1; negativa conta do fim). */
export function column(lines, delimiter, pos = 1, { keepMissing = false } = {}) {
  const d = unescapeSep(delimiter)
  const p = Number(pos)
  if (!d) throw new Error('Informe o separador')
  if (!Number.isInteger(p) || p === 0) throw new Error('A posição começa em 1')
  const out = []
  for (const l of lines) {
    const parts = l.split(d)
    const i = p > 0 ? p - 1 : parts.length + p
    if (i >= 0 && i < parts.length) out.push(parts[i].trim())
    else if (keepMissing) out.push('')
  }
  return out
}

/** Troca de lugar dois campos de cada linha. Linhas com menos campos ficam como estão. */
export function swapFields(lines, delimiter, a = 1, b = 2) {
  const d = unescapeSep(delimiter)
  if (!d) throw new Error('Informe o separador')
  const x = Number(a) - 1, y = Number(b) - 1
  if (x < 0 || y < 0) throw new Error('A posição começa em 1')
  return lines.map((l) => {
    const parts = l.split(d)
    if (x >= parts.length || y >= parts.length) return l
    ;[parts[x], parts[y]] = [parts[y], parts[x]]
    return parts.join(d)
  })
}

/** Junta a linha N da lista A com a linha N da lista B usando `glue`. */
export function zipLines(a, b, glue = '|') {
  const g = unescapeSep(glue)
  const n = Math.max(a.length, b.length)
  const out = []
  for (let i = 0; i < n; i++) out.push(`${a[i] ?? ''}${g}${b[i] ?? ''}`)
  return out
}

/** Compara duas listas: só em A, só em B e em ambas (sem repetir; ignora linhas vazias). */
export function compareLists(a, b, { ignoreCase = false, trim = true } = {}) {
  const k = (l) => low(trim ? l.trim() : l, ignoreCase)
  const ka = new Set(a.filter((l) => l.trim()).map(k))
  const kb = new Set(b.filter((l) => l.trim()).map(k))
  const uniq = (ls) => dedupe(ls.filter((l) => l.trim()).map((l) => (trim ? l.trim() : l)), { ignoreCase })
  return {
    onlyA: uniq(a).filter((l) => !kb.has(k(l))),
    onlyB: uniq(b).filter((l) => !ka.has(k(l))),
    both: uniq(a).filter((l) => kb.has(k(l))),
    union: uniq([...a, ...b]),
  }
}

/** Contadores de um texto. */
export function textStats(text) {
  const ls = splitLines(text)
  const filled = ls.filter((l) => l.trim() !== '')
  return { lines: ls.length, filled: filled.length, empty: ls.length - filled.length, unique: new Set(filled).size, chars: String(text || '').length }
}

/**
 * Catálogo das operações para a tela. `run(text, params, ctx)` recebe o texto e devolve o texto novo.
 * ctx.rand permite sorteio previsível em teste.
 */
export const OPERATIONS = [
  { id: 'dedupe', label: 'Remover duplicadas', group: 'rapida', run: (t, p) => joinLines(dedupe(splitLines(t), p)) },
  { id: 'repeated', label: 'Só as repetidas', group: 'rapida', run: (t, p) => joinLines(dedupe(removeEmpty(splitLines(t)), { ...p, mode: 'repeated' })) },
  { id: 'empty', label: 'Remover linhas vazias', group: 'rapida', run: (t) => joinLines(removeEmpty(splitLines(t))) },
  { id: 'trim', label: 'Aparar espaços', group: 'rapida', run: (t) => joinLines(trimLines(splitLines(t))) },
  { id: 'sort', label: 'Ordenar A→Z', group: 'rapida', run: (t) => joinLines(sortLines(splitLines(t))) },
  { id: 'sortdesc', label: 'Ordenar Z→A', group: 'rapida', run: (t) => joinLines(sortLines(splitLines(t), { desc: true })) },
  { id: 'sortn', label: 'Ordenar números', group: 'rapida', run: (t) => joinLines(sortLines(splitLines(t), { numeric: true })) },
  { id: 'reverse', label: 'Inverter ordem', group: 'rapida', run: (t) => joinLines(reverseLines(splitLines(t))) },
  { id: 'shuffle', label: 'Embaralhar', group: 'rapida', run: (t, p, ctx = {}) => joinLines(shuffle(splitLines(t), ctx.rand)) },
  { id: 'upper', label: 'MAIÚSCULAS', group: 'rapida', run: (t) => joinLines(upper(splitLines(t))) },
  { id: 'lower', label: 'minúsculas', group: 'rapida', run: (t) => joinLines(lower(splitLines(t))) },
  { id: 'title', label: 'Iniciais Maiúsculas', group: 'rapida', run: (t) => joinLines(titleCase(splitLines(t))) },
  { id: 'number', label: 'Numerar linhas', group: 'rapida', run: (t) => joinLines(numberLines(splitLines(t))) },
]
export const opById = Object.fromEntries(OPERATIONS.map((o) => [o.id, o]))
