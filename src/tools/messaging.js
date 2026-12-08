// Janela de 24 h da política de mensagens da Meta: a Página só responde com messaging_type=RESPONSE
// até 24 h depois da última mensagem da pessoa.
export const WINDOW_MS = 24 * 3600e3

/** Estado da janela. messages: [{ from: { id }, created_time }]. */
export function messagingWindow(messages, pageId, now = Date.now()) {
  const last = (messages || [])
    .filter((m) => m.from?.id && m.from.id !== pageId)
    .reduce((acc, m) => Math.max(acc, new Date(m.created_time).getTime() || 0), 0)
  if (!last) return { open: false, lastUserAt: null, closesAt: null, remainingMs: 0 }
  const closesAt = last + WINDOW_MS
  return { open: now < closesAt, lastUserAt: new Date(last), closesAt: new Date(closesAt), remainingMs: Math.max(0, closesAt - now) }
}

export function formatRemaining(ms) {
  const m = Math.floor(ms / 60000)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return `${h} h ${String(m % 60).padStart(2, '0')} min`
}

/** Busca simples em conversas: nome do participante, trecho e nome da Página. */
export function searchConversations(convs, q, pageId) {
  const n = (s) => String(s || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '')
  const qq = n(q)
  return convs.filter((c) => !qq || n([c.snippet, c._page?.name, ...(c.participants?.data || []).filter((p) => p.id !== (pageId || c._page?.id)).map((p) => p.name)].join(' ')).includes(qq))
}
