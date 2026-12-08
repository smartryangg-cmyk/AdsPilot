// Cliente único da Graph API / Marketing API oficial da Meta.
// Em modo demonstração, as mesmas chamadas vão para o servidor de mentira (src/mock/server.js).
import { mockGraph } from '../mock/server.js'

const SETTINGS_KEY = 'adspilot.settings'
export const defaultSettings = { token: '', version: 'v26.0', demo: true }

export function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { ...defaultSettings }
  }
}
export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* armazenamento indisponível */ }
}

export class ApiError extends Error {
  constructor(message, { code, subcode, status } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.subcode = subcode
    this.status = status
  }
  // erros que valem nova tentativa: limite de taxa e falhas temporárias
  get transient() {
    return [1, 2, 4, 17, 32, 341, 613, 80000, 80004].includes(Number(this.code)) || this.status >= 500
  }
}

export function createApi(settings = defaultSettings) {
  const base = `https://graph.facebook.com/${settings.version}`

  async function call(method, path, params = {}, { token, signal } = {}) {
    method = method.toUpperCase()
    if (settings.demo) {
      try {
        return await mockGraph(method, path, params)
      } catch (e) {
        throw new ApiError(e.message, { code: e.code, subcode: e.subcode })
      }
    }
    const url = new URL(`${base}/${String(path).replace(/^\/+/, '')}`)
    const body = new URLSearchParams()
    const all = { ...params, access_token: token || settings.token }
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined || v === null || v === '') continue
      const val = typeof v === 'object' ? JSON.stringify(v) : String(v)
      method === 'GET' || method === 'DELETE' ? url.searchParams.set(k, val) : body.set(k, val)
    }
    let res
    try {
      res = await fetch(url, method === 'GET' ? { signal } : method === 'DELETE' ? { method, signal } : { method, body, signal })
    } catch (e) {
      if (e.name === 'AbortError') throw e
      throw new ApiError('Sem conexão com graph.facebook.com', { status: 0 })
    }
    const json = await res.json().catch(() => ({ error: { message: `Resposta inválida (HTTP ${res.status})` } }))
    if (json.error) {
      const e = json.error
      throw new ApiError(`${e.error_user_msg || e.message}${e.code ? ` (código ${e.code})` : ''}`, { code: e.code, subcode: e.error_subcode, status: res.status })
    }
    return json
  }

  // percorre a paginação até `max` itens
  async function list(path, params = {}, { max = 1000, token, signal } = {}) {
    let json = await call('GET', path, { limit: 100, ...params }, { token, signal })
    let out = json.data || []
    while (!settings.demo && json.paging?.next && out.length < max) {
      const res = await fetch(json.paging.next, { signal })
      json = await res.json()
      if (json.error) throw new ApiError(json.error.message, { code: json.error.code, status: res.status })
      out = out.concat(json.data || [])
    }
    return out.slice(0, max)
  }

  return {
    demo: !!settings.demo,
    settings,
    call,
    list,
    get: (path, params, opts) => call('GET', path, params, opts),
    post: (path, params, opts) => call('POST', path, params, opts),
    del: (path, params, opts) => call('DELETE', path, params, opts),
  }
}
