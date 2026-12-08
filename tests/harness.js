// Apoio para testar utilitários sem interface: roda contra o servidor de mentira.
import { createApi } from '../src/api/client.js'
import { resetMock, mockConfig } from '../src/mock/server.js'
import { startRun, defaultConfig, validateConfig } from '../src/core/runner.js'

export function setup() {
  mockConfig.latency = 0
  const db = resetMock()
  const api = createApi({ demo: true, version: 'v26.0', token: '' })
  return { db, api }
}

/** Roda um utilitário de um recurso sobre as linhas com os ids dados. Devolve { states, counts, rows }. */
export async function runUtility(resource, utilId, ids, cfg = {}, { api, flow } = {}) {
  api ||= createApi({ demo: true })
  const util = resource.utilities.find((u) => u.id === utilId)
  if (!util) throw new Error(`utilitário ${utilId} não existe em ${resource.id}`)
  const all = await resource.load(api)
  const rows = ids ? ids.map((id) => all.find((r) => resource.rowId(r) === id) || (() => { throw new Error(`linha ${id} não carregada`) })()) : all
  const full = { ...defaultConfig(util), ...cfg }
  const errors = validateConfig(util, full)
  if (Object.keys(errors).length) throw new Error('config inválida: ' + JSON.stringify(errors))
  const run = startRun({ api, rows, rowId: resource.rowId, steps: [{ util, cfg: full }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1, ...flow } })
  const { states, counts } = await run.done
  return { states, counts, rows, state: (id) => states.get(id) }
}
