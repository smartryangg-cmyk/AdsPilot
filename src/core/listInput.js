// Entrada de lista multi-linha e distribuição entre as linhas selecionadas (spec EX-24..EX-29).
export const parseLines = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

export const defaultList = { text: '', order: 'seq', onEnd: 'skip' }

// devolve um array com o valor de cada posição (undefined = linha sem dado, deve ser pulada)
export function distribute(listCfg, count, random = Math.random) {
  const cfg = { ...defaultList, ...(listCfg || {}) }
  let lines = parseLines(cfg.text)
  if (!lines.length) return Array(count).fill(undefined)
  const shuffle = (arr) => {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const out = []
  let cycle = cfg.order === 'random' ? shuffle(lines) : lines
  for (let i = 0; i < count; i++) {
    const pos = i % lines.length
    if (i >= lines.length) {
      if (cfg.onEnd !== 'loop') { out.push(undefined); continue }
      if (pos === 0 && cfg.order === 'random') cycle = shuffle(lines) // novo ciclo, novo embaralhamento
    }
    out.push(cycle[pos])
  }
  return out
}
