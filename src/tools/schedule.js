// Validação de agendamento de post de Página.
// A Graph API exige scheduled_publish_time entre 10 minutos e 30 dias no futuro (published=false).
export const MIN_AHEAD_MS = 10 * 60e3
export const MAX_AHEAD_MS = 30 * 24 * 3600e3

/** Converte "AAAA-MM-DDTHH:mm" (hora local), Date ou número em ms. */
export function toDate(value) {
  if (value instanceof Date) return value
  if (typeof value === 'number') return new Date(value)
  const s = String(value || '').trim()
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))
  return new Date(s)
}

/**
 * Valida a data de agendamento. Vazio = publicar agora.
 * Devolve { ok, empty, error, unix, date }.
 */
export function validateSchedule(value, now = Date.now()) {
  if (value === '' || value === null || value === undefined) return { ok: true, empty: true, error: '', unix: null, date: null }
  const d = toDate(value)
  if (Number.isNaN(d.getTime())) return { ok: false, empty: false, error: 'Data de agendamento inválida', unix: null, date: null }
  const diff = d.getTime() - now
  if (diff < MIN_AHEAD_MS) return { ok: false, empty: false, error: 'O agendamento precisa ser pelo menos 10 minutos no futuro', unix: null, date: d }
  if (diff > MAX_AHEAD_MS) return { ok: false, empty: false, error: 'O agendamento pode ser no máximo 30 dias no futuro', unix: null, date: d }
  return { ok: true, empty: false, error: '', unix: Math.floor(d.getTime() / 1000), date: d }
}

/** valor para <input type=datetime-local> (hora local) */
export function toLocalInput(d) {
  const x = d instanceof Date ? d : new Date(d)
  const p = (n) => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`
}
