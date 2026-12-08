import { describe, it, expect, beforeEach } from 'vitest'
import { setup, runUtility } from '../harness.js'
import resource from '../../src/resources/ads/index.js'
import { cellText } from '../../src/core/exportData.js'

let db, api
beforeEach(() => { ({ db, api } = setup()) })
const run = (id, rows, cfg) => runUtility(resource, id, rows, cfg, { api })

describe('contas de anúncio', () => {
  it('carrega as contas com pessoas e parceiros e todas as colunas calculam', async () => {
    const rows = await resource.load(api)
    expect(rows).toHaveLength(5)
    expect(rows[0].people.map((p) => p.id)).toContain('bm_1_me')
    expect(rows[0].my_user).toBe('bm_1_me')
    for (const r of rows) for (const c of resource.columns) expect(() => cellText(c, r)).not.toThrow()
    for (const r of rows) for (const o of resource.copyOptions) expect(() => o.get(r)).not.toThrow()
    for (const r of rows) for (const f of resource.filters) for (const o of f.options) expect(typeof f.test(r, o.value)).toBe('boolean')
  })
  it('verificar: LIVE e DIE', async () => {
    const r = await run('verificar', ['act_1001', 'act_1004'])
    expect(r.state('act_1001').message).toMatch(/^LIVE/)
    expect(r.state('act_1004').message).toMatch(/^DIE · Desativada \(Integridade de anúncios\)/)
  })
  it('renomear: distribui, aplica sufixo e pula sem nome', async () => {
    const r = await run('renomear', ['act_1001', 'act_1002', 'act_1003'], { nomes: { text: 'Cliente A\nCliente B' }, sufixo: 'seq', inicio: 7 })
    expect(db.get('act_1001').name).toBe('Cliente A 7')
    expect(db.get('act_1002').name).toBe('Cliente B 8')
    expect(db.get('act_1003').name).toBe('Clínica Vita — Leads')
    expect(r.state('act_1003').log.at(-1).level).toBe('skip')
    expect(r.rows[0].name).toBe('Cliente A 7')
  })
  it('limite de gasto: define em centavos, remove e falha em conta desativada', async () => {
    let r = await run('limite', ['act_1002', 'act_1004'], { acao: 'definir', valor: 1500.5 })
    expect(db.get('act_1002').spend_cap).toBe('150050')
    expect(r.state('act_1002').message).toMatch(/1\.500,50/)
    expect(r.state('act_1004').status).toBe('ERROR')
    r = await run('limite', ['act_1002'], { acao: 'remover' })
    expect(db.get('act_1002').spend_cap).toBe('')
    r = await run('limite', ['act_1001'], { acao: 'zerar' })
    expect(db.get('act_1001').amount_spent).toBe('0')
    await expect(run('limite', ['act_1001'], { acao: 'definir', valor: '' })).rejects.toThrow(/config inválida/)
  })
  it('conceder e remover pessoas, preservando o próprio usuário', async () => {
    let r = await run('conceder', ['act_1002'], { pessoas: 'bm_1_u2 | Pedro\nbm_3_u4', papel: 'analyst' })
    expect(db.get('act_1002').assigned.find((a) => a.user === 'bm_1_u2').tasks).toEqual(['ANALYZE'])
    expect(r.state('act_1002').status).toBe('ERROR') // bm_3_u4 não é do BM dono
    expect(r.state('act_1002').message).toMatch(/1 pessoa\(s\).*1 falha/)
    r = await run('remover-pessoas', ['act_1002'], { quem: { mode: 'all', text: '', except: 'Marina' } })
    expect(db.get('act_1002').assigned.map((a) => a.user).sort()).toEqual(['bm_1_me', 'bm_1_u1'])
    expect(r.rows[0].people).toHaveLength(2)
  })
  it('sair da conta só com outro administrador', async () => {
    db.get('act_1005').assigned = [{ user: 'bm_3_me', tasks: ['MANAGE'] }, { user: 'bm_3_u2', tasks: ['ANALYZE'] }]
    let r = await run('sair', ['act_1005'])
    expect(r.state('act_1005').message).toMatch(/único administrador/)
    r = await run('sair', ['act_1001'])
    expect(db.get('act_1001').assigned.some((a) => a.user === 'bm_1_me')).toBe(false)
  })
  it('parceiros: compartilhar e remover por nome', async () => {
    let r = await run('parceiro', ['act_1002'], { bms: 'bm_2\nbm_1', papel: 'admin' })
    expect(db.get('act_1002').partners.map((p) => p.id)).toEqual(['bm_2'])
    r = await run('remover-parceiro', ['act_1001', 'act_1002'], { quais: { mode: 'name', text: 'prisma' } })
    expect(db.get('act_1001').partners).toHaveLength(0)
    expect(r.state('act_1002').log.at(-1).level).toBe('skip')
  })
  it('campanhas: cria pausada, recusa conta com pendência e exclui só as pausadas', async () => {
    let r = await run('criar-campanha', ['act_1001', 'act_1003'], { nome: '[TESTE] Nova', objetivo: 'OUTCOME_LEADS', orcamento: 50 })
    const created = db.all('campaign', (c) => c.name === '[TESTE] Nova')
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ account_id: 'act_1001', status: 'PAUSED', daily_budget: '5000' })
    expect(r.state('act_1003').status).toBe('ERROR')
    r = await run('excluir-campanhas', ['act_1001'], { quais: 'pausadas' })
    expect(r.state('act_1001').message).toBe('2 campanha(s) excluída(s)')
    expect(db.all('campaign', (c) => c.account_id === 'act_1001').map((c) => c.id).sort()).toEqual(['c_1', 'c_2'])
  })
  it('recarregar informações devolve só campos da linha', async () => {
    const [row] = await resource.load(api)
    db.get(row.id).balance = '999'
    const patch = await resource.reloadInfo(api, row, ['financeiro'])
    expect(patch.balance).toBe('999')
    expect(patch.type).toBeUndefined()
  })
})
