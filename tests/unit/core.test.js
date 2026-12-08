import { describe, it, expect } from 'vitest'
import { distribute } from '../../src/core/listInput.js'
import { matchScope } from '../../src/core/scope.js'
import { startRun, validateConfig, defaultConfig, summaryText } from '../../src/core/runner.js'
import { setup } from '../harness.js'

describe('distribuição de lista', () => {
  it('em sequência e pula quando acaba', () => expect(distribute({ text: 'a\nb' }, 3)).toEqual(['a', 'b', undefined]))
  it('volta ao início', () => expect(distribute({ text: 'a\nb', onEnd: 'loop' }, 5)).toEqual(['a', 'b', 'a', 'b', 'a']))
  it('aleatório usa cada linha uma vez por ciclo', () => expect(distribute({ text: 'a\nb\nc', order: 'random' }, 3).sort()).toEqual(['a', 'b', 'c']))
  it('ignora linhas em branco', () => expect(distribute({ text: '\n a \n\n' }, 1)).toEqual(['a']))
})

describe('escopo', () => {
  const items = [{ id: '1', name: 'Ana Lima' }, { id: '2', name: 'Pedro' }, { id: '3', name: 'Ana Souza' }]
  it('todos', () => expect(matchScope({ mode: 'all' }, items)).toHaveLength(3))
  it('por id aceita "ID | Nome"', () => expect(matchScope({ mode: 'id', text: '2 | qualquer\n9' }, items).map((i) => i.id)).toEqual(['2']))
  it('por nome é parcial e sem acento/caixa', () => expect(matchScope({ mode: 'name', text: 'ANA' }, items)).toHaveLength(2))
  it('exceção vale depois', () => expect(matchScope({ mode: 'name', text: 'ana', except: '3' }, items).map((i) => i.id)).toEqual(['1']))
})

describe('motor de execução', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const base = { api: {}, rowId: (r) => r.id, flow: { useDefaults: false, delay: 0, retry: 1, timeout: 200, threads: 1 } }
  it('roda utilitários em ordem por linha e aplica patch', async () => {
    const calls = []
    const u1 = { title: 'U1', run: async (ctx, row) => { calls.push('1' + row.id); return { message: 'ok', patch: { x: 1 } } } }
    const u2 = { title: 'U2', run: async (ctx, row) => { calls.push('2' + row.id) } }
    const { counts } = await startRun({ ...base, rows: structuredClone(rows), steps: [{ util: u1, cfg: {} }, { util: u2, cfg: {} }] }).done
    expect(calls).toEqual(['1a', '2a', '1b', '2b', '1c', '2c'])
    expect(counts).toEqual({ FINISHED: 3 })
  })
  it('erro, nova tentativa, pulo e tempo esgotado', async () => {
    let n = 0
    const util = { title: 'U', run: async (ctx, row) => {
      if (row.id === 'a') { if (n++ === 0) throw new Error('falha temporária'); return { message: 'na segunda' } }
      if (row.id === 'b') ctx.skip('sem dado')
      await new Promise((r) => setTimeout(r, 1000))
    } }
    const { states } = await startRun({ ...base, rows: structuredClone(rows), steps: [{ util, cfg: {} }] }).done
    expect(states.get('a').status).toBe('FINISHED')
    expect(states.get('a').log.some((l) => l.level === 'warn')).toBe(true)
    expect(states.get('b').log.at(-1).level).toBe('skip')
    expect(states.get('c').status).toBe('TIMEOUT')
  })
  it('erro definitivo vira ERROR e parar-no-erro interrompe o resto', async () => {
    const util = { title: 'U', run: async () => { throw Object.assign(new Error('sem permissão'), { transient: false }) } }
    const { counts } = await startRun({ ...base, flow: { ...base.flow, stopOnError: true }, rows: structuredClone(rows), steps: [{ util, cfg: {} }] }).done
    expect(counts).toEqual({ ERROR: 1, STOPPED: 2 })
  })
  it('parar é gracioso', async () => {
    const util = { title: 'U', run: () => new Promise((r) => setTimeout(r, 30)) }
    const run = startRun({ ...base, rows: structuredClone(rows), steps: [{ util, cfg: {} }] })
    run.stop()
    const { counts } = await run.done
    expect(counts.STOPPED).toBeGreaterThanOrEqual(2)
  })
  it('distribui a lista pela ordem da fila', async () => {
    const got = []
    const util = { title: 'U', fields: [{ id: 'nomes', type: 'list' }], run: async (ctx) => { const v = ctx.pick('nomes'); if (!v) ctx.skip('sem nome'); got.push(v) } }
    await startRun({ ...base, rows: structuredClone(rows), steps: [{ util, cfg: { nomes: { text: 'x\ny' } } }] }).done
    expect(got).toEqual(['x', 'y'])
  })
  it('valida configuração', () => {
    const util = { fields: [{ id: 'n', type: 'number', required: true, min: 1 }, { id: 's', type: 'scope' }, { id: 'l', type: 'list' }] }
    expect(Object.keys(validateConfig(util, defaultConfig(util))).sort()).toEqual(['l', 'n'])
    expect(validateConfig(util, { n: 0, s: { mode: 'id', text: '' }, l: { text: 'a' } })).toMatchObject({ n: 'Mínimo 1', s: 'Informe ao menos um ID' })
  })
  it('resumo', () => expect(summaryText('Renomear', { FINISHED: 2, ERROR: 1 })).toBe('Renomear: CONCLUÍDO 2 · ERRO 1'))
})

describe('servidor de mentira', () => {
  it('responde as mesmas rotas da API', async () => {
    const { api } = setup()
    expect(await api.list('me/adaccounts')).toHaveLength(5)
    await api.post('c_1', { status: 'PAUSED' })
    expect((await api.get('c_1')).effective_status).toBe('PAUSED')
    await expect(api.get('nao_existe')).rejects.toThrow(/não existe/)
  })
})
