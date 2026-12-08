// Spintax: {a|b|c} sorteia uma das alternativas; pode aninhar ({Oi|Olá {amigo|amiga}}).
// Chaves sem "|" (ex.: {nome}) são variáveis e ficam intactas; chave sem par também fica como texto.

/** Converte o texto em árvore: string | { options: Node[][] } */
export function parseSpintax(text) {
  const s = String(text ?? '')
  let i = 0
  function parseSeq(inGroup) {
    const nodes = []
    let buf = ''
    while (i < s.length) {
      const c = s[i]
      if (c === '{') {
        const start = i
        i++
        const g = parseGroup()
        if (g === null) { buf += s.slice(start, i); continue }
        if (buf) nodes.push(buf)
        buf = ''
        if (g.options.length < 2) { nodes.push('{', ...g.options[0], '}'); continue } // {nome}: variável
        nodes.push(g)
        continue
      }
      if (inGroup && (c === '|' || c === '}')) break
      buf += c
      i++
    }
    if (buf) nodes.push(buf)
    return nodes
  }
  function parseGroup() {
    const options = []
    for (;;) {
      options.push(parseSeq(true))
      if (i >= s.length) return null // sem fechar
      if (s[i] === '|') { i++; continue }
      if (s[i] === '}') { i++; return { options } }
    }
  }
  const out = []
  // texto de topo: '|' e '}' soltos são texto comum
  while (i < s.length) {
    out.push(...parseSeq(false))
    if (i < s.length) { out.push(s[i]); i++ }
  }
  return out
}

const render = (nodes, pick) => nodes.map((n) => (typeof n === 'string' ? n : render(n.options[pick(n.options.length)], pick))).join('')

/** Sorteia uma variação. rand() injetável (0 ≤ x < 1). */
export function spin(text, rand = Math.random) {
  return render(parseSpintax(text), (n) => Math.min(n - 1, Math.floor(rand() * n)))
}

const countNodes = (nodes) => nodes.reduce((acc, n) => acc * (typeof n === 'string' ? 1 : n.options.reduce((s, o) => s + countNodes(o), 0)), 1)

/** Quantas variações diferentes o texto pode gerar (pode ser enorme). */
export const countVariations = (text) => countNodes(parseSpintax(text))

export const hasSpintax = (text) => parseSpintax(text).some((n) => typeof n !== 'string')

/** Lista todas as variações, até `limit`. */
export function allVariations(text, limit = 100) {
  const expand = (nodes) => {
    let acc = ['']
    for (const n of nodes) {
      const parts = typeof n === 'string' ? [n] : n.options.flatMap((o) => expand(o))
      const next = []
      for (const a of acc) for (const p of parts) { next.push(a + p); if (next.length >= limit) break }
      acc = next.slice(0, limit)
    }
    return acc
  }
  return expand(parseSpintax(text)).slice(0, limit)
}

/** Aponta problemas comuns: chave aberta sem fechar, chave fechada sobrando, alternativa vazia. */
export function checkSpintax(text) {
  const s = String(text ?? '')
  const problems = []
  let depth = 0
  for (const c of s) {
    if (c === '{') depth++
    else if (c === '}') { if (depth === 0) { problems.push('Há uma "}" sem a "{" correspondente'); break } depth-- }
  }
  if (depth > 0) problems.push('Há uma "{" sem fechar')
  if (/\{\||\|\}|\|\|/.test(s)) problems.push('Há uma alternativa vazia (ex.: {a||b})')
  return problems
}

/** Troca variáveis {nome} pelos valores dados; as que não existem ficam como estão. */
export const fillVars = (text, vars = {}) => String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m))
