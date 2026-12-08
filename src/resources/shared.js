// Apoio comum aos recursos.
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i) } }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return out
}
// chamada opcional: falha vira valor padrão (uma conta sem permissão não derruba a carga das outras)
export const soft = (promise, fallback) => promise.catch(() => fallback)

export const fatal = (message) => Object.assign(new Error(message), { transient: false })

export const fmtMoney = (cents, currency = 'BRL') => {
  try { return (Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency }) } catch { return `${(Number(cents) / 100).toFixed(2)} ${currency}` }
}

// papéis em contas de anúncio (tarefas oficiais da Marketing API)
export const AD_ROLES = {
  admin: { label: 'Administrador', tasks: ['MANAGE', 'ADVERTISE', 'ANALYZE', 'DRAFT'] },
  advertiser: { label: 'Anunciante', tasks: ['ADVERTISE', 'ANALYZE', 'DRAFT'] },
  analyst: { label: 'Analista', tasks: ['ANALYZE'] },
}
export const AD_ROLE_OPTIONS = Object.entries(AD_ROLES).map(([value, r]) => ({ value, label: r.label }))
export function roleOfTasks(tasks = []) {
  if (tasks.includes('MANAGE')) return 'Administrador'
  if (tasks.includes('ADVERTISE')) return 'Anunciante'
  if (tasks.includes('ANALYZE')) return 'Analista'
  return tasks.length ? tasks.join(', ') : ''
}

// IDs colados: um por linha (aceita "ID | Nome"), ou separados por espaço, vírgula ou ponto e vírgula
export function cleanIds(text, prefix) {
  const out = []
  for (const line of String(text || '').split(/[\n,;]+/)) {
    const parts = line.includes('|') ? [line.split('|')[0]] : line.split(/\s+/)
    for (const p of parts) {
      const id = p.trim()
      if (id) out.push(prefix && id.startsWith(prefix) ? id.slice(prefix.length) : id)
    }
  }
  return [...new Set(out)]
}

// notas locais por ativo (não vão para a Meta)
export const notes = {
  all(kind) { try { return JSON.parse(localStorage.getItem(`adspilot.notes.${kind}`) || '{}') } catch { return {} } },
  set(kind, id, text) {
    const all = notes.all(kind)
    if (text) all[id] = text; else delete all[id]
    try { localStorage.setItem(`adspilot.notes.${kind}`, JSON.stringify(all)) } catch { /* sem armazenamento */ }
  },
}

// o usuário do token dentro de cada BM: { [bmId]: businessUserId }
export async function myBusinessUsers(api) {
  const list = await soft(api.list('me/business_users', { fields: 'id,name,role,business{id,name}' }), [])
  return Object.fromEntries(list.filter((u) => u.business?.id).map((u) => [u.business.id, u.id]))
}
