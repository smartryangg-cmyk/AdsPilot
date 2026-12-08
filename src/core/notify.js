// Aviso no Telegram ao fim de execuções. O token do bot e o chat id ficam só neste navegador (localStorage).
export const NOTIFY_KEY = 'adspilot.notify'
export const defaultNotify = { enabled: false, botToken: '', chatId: '' }

export function loadNotify() {
  try { return { ...defaultNotify, ...(JSON.parse(localStorage.getItem(NOTIFY_KEY) || '{}') || {}) } } catch { return { ...defaultNotify } }
}
export function saveNotify(cfg) {
  try { localStorage.setItem(NOTIFY_KEY, JSON.stringify({ ...defaultNotify, ...cfg })) } catch { /* sem armazenamento */ }
}

export const isNotifyReady = (cfg) => !!(cfg && cfg.botToken && String(cfg.chatId).trim())

/** Envia uma mensagem pelo bot. Lança Error com a descrição do Telegram em caso de falha. */
export async function sendTelegram(cfg, text) {
  if (!isNotifyReady(cfg)) throw new Error('Preencha o token do bot e o chat id')
  let res
  try {
    res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(String(cfg.botToken).trim()).replace(/%3A/gi, ':')}/sendMessage`, {
      method: 'POST',
      // corpo em formulário: requisição "simples", sem pré-verificação de CORS
      body: new URLSearchParams({ chat_id: String(cfg.chatId).trim(), text: String(text).slice(0, 4000), disable_web_page_preview: 'true' }),
    })
  } catch {
    throw new Error('Sem conexão com api.telegram.org')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.ok === false) throw new Error(json.description || `Telegram respondeu HTTP ${res.status}`)
  return json
}

/**
 * Chame ao terminar uma execução. Só envia se o aviso estiver ligado e configurado.
 * Nunca lança: devolve { sent: true } ou { sent: false, reason }.
 */
export async function notifyRunFinished({ title, summary } = {}) {
  const cfg = loadNotify()
  if (!cfg.enabled) return { sent: false, reason: 'desligado' }
  if (!isNotifyReady(cfg)) return { sent: false, reason: 'incompleto' }
  const text = `AdsPilot · ${title || 'Execução concluída'}\n${summary || ''}`.trim()
  try { await sendTelegram(cfg, text); return { sent: true } } catch (e) { return { sent: false, reason: e.message } }
}
