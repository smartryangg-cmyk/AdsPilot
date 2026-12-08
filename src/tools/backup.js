// Exportar/importar configurações e dados locais do AdsPilot (chaves "adspilot.*" do localStorage).
export const PREFIX = 'adspilot.'
export const BACKUP_FORMAT = 'adspilot.backup.v1'
export const SECRET_KEYS = { 'adspilot.settings': ['token'], 'adspilot.notify': ['botToken'] }

const parse = (v) => { try { return JSON.parse(v) } catch { return v } }

/** entries: [[chave, valorTexto]]. Sem includeSecrets, tira o token da Meta e o token do bot. */
export function buildBackup(entries, { includeSecrets = false, now = new Date() } = {}) {
  const data = {}
  for (const [k, v] of entries) {
    if (!k.startsWith(PREFIX)) continue
    let val = parse(v)
    const secrets = SECRET_KEYS[k]
    if (secrets && val && typeof val === 'object' && !includeSecrets) {
      val = { ...val }
      for (const s of secrets) delete val[s]
    }
    data[k] = val
  }
  return { format: BACKUP_FORMAT, exported: now.toISOString(), includesSecrets: !!includeSecrets, data }
}

/**
 * Valida o arquivo e devolve as entradas a gravar: [[chave, valorTexto]].
 * Segredos ausentes no arquivo são mantidos do valor atual (current: { chave: valorTexto }).
 */
export function restoreBackup(json, current = {}) {
  if (!json || typeof json !== 'object' || json.format !== BACKUP_FORMAT || typeof json.data !== 'object' || !json.data) {
    throw new Error('Arquivo não é um backup do AdsPilot')
  }
  const out = []
  for (const [k, v] of Object.entries(json.data)) {
    if (!k.startsWith(PREFIX)) continue
    let val = v
    const secrets = SECRET_KEYS[k]
    if (secrets && val && typeof val === 'object') {
      const cur = parse(current[k] ?? 'null')
      val = { ...val }
      for (const s of secrets) if (val[s] === undefined && cur && typeof cur === 'object' && cur[s] !== undefined) val[s] = cur[s]
    }
    out.push([k, JSON.stringify(val)])
  }
  return out
}

/** Lê todas as chaves do app de um Storage. */
export const storageEntries = (storage) => {
  const out = []
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(PREFIX)) out.push([k, storage.getItem(k)]) }
  return out
}
