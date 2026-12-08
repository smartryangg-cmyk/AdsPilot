// Escopo dentro de cada ativo: Todos / Por ID / Por nome, com lista de exceções (spec EX-19..EX-23).
import { parseLines } from './listInput.js'

export const defaultScope = { mode: 'all', text: '', except: '' }

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
// aceita "ID" ou "ID | Nome": só o ID inicial identifica
const idOf = (line) => line.split('|')[0].trim()

export function matchScope(scopeCfg, items, { id = (i) => i.id, name = (i) => i.name } = {}) {
  const cfg = { ...defaultScope, ...(scopeCfg || {}) }
  let out
  if (cfg.mode === 'id') {
    const ids = new Set(parseLines(cfg.text).map(idOf))
    out = items.filter((i) => ids.has(String(id(i))))
  } else if (cfg.mode === 'name') {
    const keys = parseLines(cfg.text).map(norm).filter(Boolean)
    out = items.filter((i) => keys.some((k) => norm(name(i)).includes(k)))
  } else out = [...items]
  // exceções valem depois de localizar os alvos; casam por ID exato ou por nome parcial
  const ex = parseLines(cfg.except)
  if (ex.length) {
    const exIds = new Set(ex.map(idOf))
    const exNames = ex.map(norm)
    out = out.filter((i) => !exIds.has(String(id(i))) && !exNames.some((k) => k && norm(name(i)).includes(k)))
  }
  return out
}

export function validateScope(scopeCfg) {
  const cfg = { ...defaultScope, ...(scopeCfg || {}) }
  if (cfg.mode !== 'all' && !parseLines(cfg.text).length) return cfg.mode === 'id' ? 'Informe ao menos um ID' : 'Informe ao menos um nome'
  return null
}
