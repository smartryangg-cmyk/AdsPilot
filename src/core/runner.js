// Motor de execução de utilitários (spec seção 3 de docs/specs/grade.md).
// Lógica pura: não depende de React. A interface assina `onUpdate`.
import { distribute } from './listInput.js'
import { validateScope } from './scope.js'

export const STATUS = ['QUEUED', 'RUNNING', 'RETRY', 'SUCCESS', 'FINISHED', 'ERROR', 'TIMEOUT', 'STOPPED']
export const STATUS_LABEL = {
  QUEUED: 'Na fila', RUNNING: 'Executando', RETRY: 'Tentando de novo', SUCCESS: 'Sucesso',
  FINISHED: 'Concluído', ERROR: 'Erro', TIMEOUT: 'Tempo esgotado', STOPPED: 'Parado',
}
export const FAILED = ['ERROR', 'TIMEOUT', 'STOPPED']

export const defaultFlow = { useDefaults: true, delay: 500, retry: 1, timeout: 30000, stopOnError: false, threads: 3 }
export const flowOf = (f) => (!f || f.useDefaults !== false ? { ...defaultFlow, stopOnError: !!f?.stopOnError } : { ...defaultFlow, ...f })

export class SkipRow extends Error {
  constructor(message) { super(message); this.name = 'SkipRow' }
}

export function defaultConfig(util) {
  const cfg = {}
  for (const f of util.fields || []) {
    if (f.default !== undefined) cfg[f.id] = structuredClone(f.default)
    else if (f.type === 'list') cfg[f.id] = { text: '', order: 'seq', onEnd: 'skip' }
    else if (f.type === 'scope') cfg[f.id] = { mode: 'all', text: '', except: '' }
    else if (f.type === 'checkbox') cfg[f.id] = false
    else if (f.type === 'select') cfg[f.id] = f.options?.[0]?.value ?? ''
    else cfg[f.id] = ''
  }
  return cfg
}

// devolve { campo: 'mensagem' }; vazio = configuração válida
export function validateConfig(util, cfg = {}) {
  const errors = {}
  for (const f of util.fields || []) {
    if (f.showIf && !f.showIf(cfg)) continue
    const v = cfg[f.id]
    if (f.type === 'scope') {
      const e = validateScope(v)
      if (e) errors[f.id] = e
    } else if (f.type === 'list') {
      if (f.required !== false && !String(v?.text || '').trim()) errors[f.id] = 'Informe ao menos uma linha'
    } else if (f.required && (v === undefined || v === null || String(v).trim() === '')) errors[f.id] = 'Campo obrigatório'
    else if ((f.type === 'number' || f.type === 'money') && v !== '' && v !== undefined && v !== null) {
      const n = Number(v)
      if (Number.isNaN(n)) errors[f.id] = 'Número inválido'
      else if (f.min !== undefined && n < f.min) errors[f.id] = `Mínimo ${f.min}`
      else if (f.max !== undefined && n > f.max) errors[f.id] = `Máximo ${f.max}`
    }
  }
  return { ...errors, ...(util.validate?.(cfg) || {}) }
}

const sleep = (ms, signal) => new Promise((res) => {
  if (!ms) return res()
  const t = setTimeout(res, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true })
})

/**
 * @param {object} o
 * @param {object} o.api        cliente (src/api/client.js)
 * @param {object[]} o.rows     linhas capturadas no clique de Iniciar, na ordem de exibição
 * @param {(row)=>string} o.rowId
 * @param {{util:object,cfg:object}[]} o.steps  utilitários ligados, de cima para baixo
 * @param {object} o.flow       delay/retry/timeout/stopOnError/threads
 * @param {(rowId, state)=>void} o.onUpdate  state = {status, message, hadError, log:[{time, util, step, message, level}]}
 * @param {(rowId, patch)=>void} o.onPatch   atualiza colunas da linha
 */
export function startRun({ api, rows, rowId, steps, flow, onUpdate = () => {}, onPatch = () => {}, random }) {
  const f = flowOf(flow)
  const ctrl = new AbortController()
  let stopping = false
  let halted = false
  const states = new Map()
  const set = (id, patch) => {
    const s = { ...states.get(id), ...patch }
    states.set(id, s)
    onUpdate(id, s)
    return s
  }
  const log = (id, util, message, level = 'info', step) => {
    const s = states.get(id)
    set(id, { log: [...s.log, { time: Date.now(), util: util?.title || '', step, message, level }] })
  }
  rows.forEach((r) => set(rowId(r), { status: 'QUEUED', message: '', hadError: false, log: [] }))

  // distribuição de listas: decidida uma vez, pela ordem das linhas na fila
  const picks = steps.map(({ util, cfg }) => {
    const map = {}
    for (const fld of util.fields || []) if (fld.type === 'list') map[fld.id] = distribute(cfg[fld.id], rows.length, random)
    return map
  })

  async function runStep(step, si, row, index, shared) {
    const id = rowId(row)
    const { util, cfg } = step
    let attempt = 0
    for (;;) {
      let timer
      const stepCtrl = new AbortController()
      const onAbort = () => stepCtrl.abort()
      ctrl.signal.addEventListener('abort', onAbort, { once: true })
      const ctx = {
        api, index, total: rows.length, signal: stepCtrl.signal, shared,
        log: (message, stepName) => log(id, util, message, 'info', stepName),
        skip: (message) => { throw new SkipRow(message) },
        pick: (fieldId) => picks[si][fieldId]?.[index],
        patch: (p) => { Object.assign(row, p); onPatch(id, p) },
      }
      try {
        const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('Tempo esgotado'), { name: 'TimeoutError' })), f.timeout) })
        const result = await Promise.race([util.run(ctx, row, cfg, shared), timeout])
        if (result?.patch) ctx.patch(result.patch)
        return { ok: true, message: result?.message || 'OK' }
      } catch (e) {
        if (e.name === 'SkipRow') return { ok: true, skipped: true, message: e.message || 'Pulado' }
        if (e.name === 'TimeoutError') { stepCtrl.abort(); return { ok: false, status: 'TIMEOUT', message: `Passou de ${f.timeout} ms` } }
        if (e.name === 'AbortError' || ctrl.signal.aborted) return { ok: false, status: 'STOPPED', message: 'Interrompido' }
        const canRetry = attempt < f.retry && e.transient !== false && !stopping
        if (!canRetry) return { ok: false, status: 'ERROR', message: e.message || String(e) }
        attempt++
        set(id, { status: 'RETRY', message: `Tentativa ${attempt + 1}` })
        log(id, util, `${e.message}. Nova tentativa (${attempt}/${f.retry})`, 'warn')
        await sleep(f.delay, ctrl.signal)
        set(id, { status: 'RUNNING' })
      } finally {
        clearTimeout(timer)
        ctrl.signal.removeEventListener('abort', onAbort)
      }
    }
  }

  async function runRow(row, index, shareds) {
    const id = rowId(row)
    if (stopping || halted) return set(id, { status: 'STOPPED', message: 'Não iniciado' })
    set(id, { status: 'RUNNING', message: '' })
    let hadError = false
    let last = ''
    let finalStatus = 'FINISHED'
    for (let si = 0; si < steps.length; si++) {
      if (si > 0) await sleep(f.delay, ctrl.signal)
      if (stopping || halted) { finalStatus = 'STOPPED'; last = 'Interrompido antes de terminar'; break }
      const r = await runStep(steps[si], si, row, index, shareds[si])
      const util = steps[si].util
      if (r.ok) {
        log(id, util, r.message, r.skipped ? 'skip' : 'ok')
        set(id, { status: 'SUCCESS', message: r.message })
        last = r.message
      } else {
        log(id, util, r.message, 'error')
        hadError = true
        last = r.message
        if (r.status !== 'ERROR') { finalStatus = r.status; break }
        finalStatus = steps.length > 1 && si < steps.length - 1 ? 'FINISHED' : 'ERROR'
        if (f.stopOnError) { halted = true; finalStatus = 'ERROR'; break }
      }
    }
    // uma cadeia com erro no meio termina FINISHED com hadError (spec GR-72)
    if (finalStatus === 'FINISHED' && hadError && steps.length === 1) finalStatus = 'ERROR'
    set(id, { status: finalStatus, message: last, hadError })
  }

  const done = (async () => {
    const shareds = []
    for (const { util, cfg } of steps) {
      try { shareds.push(util.prepare ? await util.prepare({ api, signal: ctrl.signal }, rows, cfg) : undefined) }
      catch (e) {
        rows.forEach((r) => { log(rowId(r), util, `Preparação falhou: ${e.message}`, 'error'); set(rowId(r), { status: 'ERROR', message: e.message, hadError: true }) })
        return summary()
      }
    }
    let next = 0
    const worker = async () => {
      while (next < rows.length) {
        const index = next++
        await runRow(rows[index], index, shareds)
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, Math.min(f.threads, rows.length)) }, worker))
    return summary()
  })()

  function summary() {
    const counts = {}
    for (const s of states.values()) counts[s.status] = (counts[s.status] || 0) + 1
    return { counts, total: rows.length, states }
  }

  return {
    done,
    // parada graciosa: termina o que está em andamento e não aceita trabalho novo (spec EX-40)
    stop() { stopping = true },
    // interrompe também as chamadas em andamento
    abort() { stopping = true; ctrl.abort() },
    get stopping() { return stopping },
  }
}

// "Nome da ação: SUCESSO 2 · PARADO 1 · ERRO 1" — só estados com contagem, erros por último (spec GR-80)
export function summaryText(title, counts) {
  const order = ['FINISHED', 'SUCCESS', 'QUEUED', 'RUNNING', 'RETRY', 'STOPPED', 'TIMEOUT', 'ERROR']
  const parts = order.filter((s) => counts[s]).map((s) => `${STATUS_LABEL[s].toUpperCase()} ${counts[s]}`)
  return parts.length ? `${title}: ${parts.join(' · ')}` : `${title}: nada foi processado`
}
