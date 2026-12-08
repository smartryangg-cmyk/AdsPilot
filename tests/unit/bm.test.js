import { describe, it, expect, beforeEach } from 'vitest'
import { setup, runUtility } from '../harness.js'
import resource from '../../src/resources/bm/index.js'
import { cellText } from '../../src/core/exportData.js'

let db, api
beforeEach(() => { ({ db, api } = setup()) })
const run = (id, rows, cfg) => runUtility(resource, id, rows, cfg, { api })
const pendingOf = (bm) => db.all('pending_user', (u) => u.business_id === bm)
const usersOf = (bm) => db.all('business_user', (u) => u.business_id === bm)

describe('Business Managers', () => {
  it('declara o recurso e o que ficou de fora', () => {
    expect(resource).toMatchObject({ id: 'bm', replaces: 'bms', nav: { group: 'Business', label: 'Business Managers', icon: '▦', order: 10 } })
    expect(resource.unavailable.length).toBeGreaterThan(5)
    for (const u of resource.unavailable) expect(['api', 'escopo']).toContain(u.reason)
    const ids = resource.utilities.map((u) => u.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('carrega os BMs com pessoas e ativos, e todas as colunas calculam', async () => {
    const rows = await resource.load(api)
    expect(rows).toHaveLength(3)
    const b1 = rows.find((r) => r.id === 'bm_1')
    expect(b1.my_user).toBe('bm_1_me')
    expect(b1.my_role).toBe('ADMIN')
    expect(b1.owned_accounts.map((a) => a.id).sort()).toEqual(['act_1001', 'act_1002'])
    expect(b1.client_accounts.map((a) => a.id)).toEqual(['act_1003'])
    expect(b1.invites).toHaveLength(1)
    expect(b1.system_users).toHaveLength(1)
    expect(b1.pages.map((p) => p.id)).toEqual(['pg_1'])
    expect(b1.pixels.map((p) => p.id)).toContain('px_1')
    const b3 = rows.find((r) => r.id === 'bm_3')
    expect(b3.partners).toEqual([])
    expect(b3.pending_assets.map((p) => p.asset_id)).toEqual(['act_1003'])
    expect(b3.client_accounts.map((a) => a.id)).toEqual(['act_1001'])
    const col = (id) => resource.columns.find((c) => c.id === id)
    expect(col('invites').value(b3)).toBe(2)
    expect(col('admins').value(b1)).toBe(2)
    expect(col('status').value(b1)).toBe('Verificado')
    for (const r of rows) for (const c of resource.columns) expect(() => cellText(c, r)).not.toThrow()
    for (const r of rows) for (const o of resource.copyOptions) expect(() => o.get(r)).not.toThrow()
    for (const r of rows) for (const f of resource.filters) for (const o of f.options) expect(typeof f.test(r, o.value)).toBe('boolean')
    // linha sem dados de pessoas/ativos (carga parcial) não quebra
    for (const c of resource.columns) expect(() => cellText(c, { id: 'x', name: 'x' })).not.toThrow()
  })

  it('recarregar informações devolve só os grupos pedidos', async () => {
    const [row] = await resource.load(api)
    db.get(row.id).verification_status = 'rejected'
    let patch = await resource.reloadInfo(api, row, ['dados'])
    expect(patch.verification_status).toBe('rejected')
    expect(patch.people).toBeUndefined()
    patch = await resource.reloadInfo(api, row, ['pessoas'])
    expect(patch.my_role).toBe('ADMIN')
    expect(patch.type).toBeUndefined()
  })

  it('verificar: acessível e erro em BM que sumiu', async () => {
    let r = await run('verificar', ['bm_1'])
    expect(r.state('bm_1').message).toMatch(/^Acessível · Verificado · 3 pessoa\(s\) · 2 conta/)
    const rows = await resource.load(api)
    db.remove('bm_2')
    const { startRun, defaultConfig } = await import('../../src/core/runner.js')
    const util = resource.utilities.find((u) => u.id === 'verificar')
    const res = await startRun({ api, rows: rows.filter((x) => x.id === 'bm_2'), rowId: (x) => x.id, steps: [{ util, cfg: defaultConfig(util) }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('bm_2').status).toBe('ERROR')
  })

  it('renomear: aplica a lista, pula sem nome e falha sem ser admin', async () => {
    let r = await run('renomear', ['bm_1', 'bm_2'], { nomes: { text: 'Aurora Holding' }, sufixo: 'nenhum' })
    expect(db.get('bm_1').name).toBe('Aurora Holding')
    expect(db.get('act_1001').business.name).toBe('Aurora Holding')
    expect(r.state('bm_2').log.at(-1).level).toBe('skip')
    db.get('bm_2_me').role = 'EMPLOYEE'
    r = await run('renomear', ['bm_2'], { nomes: { text: 'Outro' } })
    expect(r.state('bm_2').status).toBe('ERROR')
    expect(db.get('bm_2').name).toBe('Vita Saúde')
    await expect(run('renomear', ['bm_1'], { nomes: { text: '' } })).rejects.toThrow(/config inválida/)
  })

  it('nota: grava e apaga', async () => {
    let r = await run('nota', ['bm_1'], { texto: 'cliente antigo' })
    expect(r.rows[0].note).toBe('cliente antigo')
    r = await run('nota', ['bm_1'], { texto: '' })
    expect(r.state('bm_1').message).toBe('Nota apagada')
  })

  it('convidar pessoas: cria convites, recusa repetido e e-mail inválido', async () => {
    const r = await run('convidar', ['bm_2'], { emails: 'novo@vita.example\ngerente@vita.example | admin\nhelena@vita.example', papel: 'EMPLOYEE' })
    const p = pendingOf('bm_2')
    expect(p.map((x) => x.email).sort()).toEqual(['gerente@vita.example', 'novo@vita.example'])
    expect(p.find((x) => x.email === 'gerente@vita.example').role).toBe('ADMIN')
    expect(r.state('bm_2').status).toBe('ERROR') // helena já está no BM
    expect(r.state('bm_2').message).toMatch(/2 convite\(s\).*1 falha/)
    expect(r.rows[0].invites).toHaveLength(2)
    await expect(run('convidar', ['bm_2'], { emails: 'sem-arroba' })).rejects.toThrow(/config inválida/)
  })

  it('cancelar convites: por e-mail, com exceção, e pula BM sem convites', async () => {
    let r = await run('cancelar-convites', ['bm_3', 'bm_2'], { quais: { mode: 'all', text: '', except: 'financeiro' } })
    expect(pendingOf('bm_3').map((x) => x.email)).toEqual(['financeiro@prisma.example'])
    expect(r.state('bm_3').message).toBe('1 convite(s) cancelado(s)')
    expect(r.state('bm_2').log.at(-1).level).toBe('skip')
    db.get('bm_3_me').role = 'EMPLOYEE'
    r = await run('cancelar-convites', ['bm_3'], { quais: { mode: 'all' } })
    expect(r.state('bm_3').status).toBe('ERROR')
    expect(pendingOf('bm_3')).toHaveLength(1)
  })

  it('remover pessoas: nunca remove você e a Meta recusa o último admin', async () => {
    let r = await run('remover-pessoas', ['bm_1'], { quem: { mode: 'name', text: 'pedro' } })
    expect(usersOf('bm_1').map((u) => u.id).sort()).toEqual(['bm_1_me', 'bm_1_u1'])
    expect(db.get('act_1001').assigned.some((a) => a.user === 'bm_1_u2')).toBe(false)
    expect(r.rows[0].people).toHaveLength(2)
    r = await run('remover-pessoas', ['bm_2'], { quem: { mode: 'all' } })
    expect(usersOf('bm_2').map((u) => u.id).sort()).toEqual(['bm_2_me'])
    // só você e outro admin: rebaixar você e tentar tirar o outro admin
    db.get('bm_3_me').role = 'EMPLOYEE'
    db.get('bm_3_u2').role = 'EMPLOYEE'
    r = await run('remover-pessoas', ['bm_3'], { quem: { mode: 'all' } })
    expect(r.state('bm_3').status).toBe('ERROR')
  })

  it('alterar papel: promove, pula quem já tem o papel e recusa rebaixar o último admin', async () => {
    let r = await run('alterar-papel', ['bm_1'], { quem: { mode: 'id', text: 'bm_1_u2' }, papel: 'ADMIN' })
    expect(db.get('bm_1_u2').role).toBe('ADMIN')
    expect(db.get('bm_1_me').role).toBe('ADMIN')
    r = await run('alterar-papel', ['bm_1'], { quem: { mode: 'id', text: 'bm_1_u2' }, papel: 'ADMIN' })
    expect(r.state('bm_1').log.at(-1).level).toBe('skip')
    // rebaixar a Dra. Helena deixa só você de admin: permitido; você nunca é alterado
    r = await run('alterar-papel', ['bm_2'], { quem: { mode: 'all' }, papel: 'FINANCE_ANALYST' })
    expect(db.get('bm_2_u3').role).toBe('FINANCE_ANALYST')
    // sem ser admin
    db.get('bm_3_me').role = 'EMPLOYEE'
    r = await run('alterar-papel', ['bm_3'], { quem: { mode: 'all' }, papel: 'ADMIN' })
    expect(r.state('bm_3').status).toBe('ERROR')
  })

  it('sair do BM só com outro administrador', async () => {
    db.get('bm_2_u3').role = 'EMPLOYEE'
    let r = await run('sair', ['bm_2'])
    expect(r.state('bm_2').message).toMatch(/único administrador/)
    expect(db.get('bm_2_me')).toBeTruthy()
    r = await run('sair', ['bm_1'])
    expect(r.state('bm_1').message).toBe('Você saiu do BM')
    expect(db.get('bm_1_me')).toBeUndefined()
    expect(db.get('act_1001').assigned.some((a) => a.user === 'bm_1_me')).toBe(false)
  })

  it('atribuir ativos: contas de anúncio com papel e falha para ativo sem permissão', async () => {
    let r = await run('atribuir-ativos', ['bm_1'], { tipo: 'conta', ativos: { mode: 'name', text: 'remarketing' }, pessoas: { mode: 'id', text: 'bm_1_u2' }, papel: 'analyst' })
    expect(r.state('bm_1').message).toBe('1 acesso(s) em 1 conta(s) de anúncio')
    expect(db.get('act_1002').assigned.find((a) => a.user === 'bm_1_u2').tasks).toEqual(['ANALYZE'])
    // pixel em que você só analisa (px_12, do módulo de pixels) recusa a atribuição
    if (db.get('px_12')) {
      r = await run('atribuir-ativos', ['bm_3'], { tipo: 'pixel', ativos: { mode: 'id', text: 'px_12' }, pessoas: { mode: 'id', text: 'bm_3_u2' }, papel: 'analyst' })
      expect(r.state('bm_3').status).toBe('ERROR')
    }
    r = await run('atribuir-ativos', ['bm_2'], { tipo: 'conta', ativos: { mode: 'all' }, pessoas: { mode: 'name', text: 'ninguém' }, papel: 'analyst' })
    expect(r.state('bm_2').log.at(-1).level).toBe('skip')
  })

  it('criar conta de anúncio: cria com moeda e fuso e para no limite do BM', async () => {
    let r = await run('criar-conta', ['bm_1'], { nome: 'Aurora — Nova', quantidade: 2, moeda: 'USD', fuso: '7' })
    const created = db.all('adaccount', (a) => a.name.startsWith('Aurora — Nova'))
    expect(created.map((a) => a.name).sort()).toEqual(['Aurora — Nova 1', 'Aurora — Nova 2'])
    expect(created[0]).toMatchObject({ currency: 'USD', timezone_name: 'America/New_York', business: { id: 'bm_1' } })
    expect(r.rows[0].owned_accounts).toHaveLength(4)
    // bm_3 tem limite 3 e já possui 2
    r = await run('criar-conta', ['bm_3', 'bm_2'], { nome: 'Prisma Extra', quantidade: 3 })
    expect(db.all('adaccount', (a) => a.name.startsWith('Prisma Extra'))).toHaveLength(1)
    expect(r.state('bm_3').status).toBe('ERROR')
    expect(r.state('bm_3').message).toMatch(/1 conta\(s\) criada\(s\).*limite/)
    expect(r.state('bm_2').message).toMatch(/Nenhuma conta criada: limite/)
  })

  it('compartilhar e remover BM parceiro', async () => {
    let r = await run('compartilhar-conta', ['bm_1'], { contas: { mode: 'name', text: 'remarketing' }, bms: 'bm_2\nbm_1', papel: 'analyst' })
    expect(db.get('act_1002').partners.map((p) => p.id)).toEqual(['bm_2'])
    expect(r.rows[0].partners.map((p) => p.id).sort()).toEqual(['bm_2', 'bm_3'])
    r = await run('compartilhar-conta', ['bm_1'], { contas: { mode: 'all' }, bms: 'bm_999' })
    expect(r.state('bm_1').status).toBe('ERROR')
    r = await run('remover-parceiro', ['bm_1'], { quais: { mode: 'name', text: 'prisma' } })
    expect(db.get('act_1001').partners).toHaveLength(0)
    expect(db.get('act_1002').partners.map((p) => p.id)).toEqual(['bm_2'])
    r = await run('remover-parceiro', ['bm_3'], { quais: { mode: 'all' } })
    expect(r.state('bm_3').log.at(-1).level).toBe('skip')
  })

  it('reivindicar e pedir acesso a contas e Páginas', async () => {
    let r = await run('solicitar-ativo', ['bm_2'], { acao: 'pedir-conta', ids: '1005\nact_1003\nact_9999', papel: 'analyst' })
    expect(db.get('bm_2').pending.map((p) => p.asset)).toEqual(['act_1005'])
    expect(r.state('bm_2').status).toBe('ERROR') // própria e inexistente
    expect(r.state('bm_2').message).toMatch(/0 confirmado\(s\), 1 aguardando.*2 falha/)
    r = await run('solicitar-ativo', ['bm_2'], { acao: 'reivindicar-pagina', ids: 'pg_3' })
    expect(r.state('bm_2').message).toBe('0 confirmado(s), 1 aguardando aprovação')
    expect(r.rows[0].pending_assets.map((p) => p.asset_id).sort()).toEqual(['act_1005', 'pg_3'])
    r = await run('solicitar-ativo', ['bm_1'], { acao: 'reivindicar-conta', ids: 'act_1001' })
    expect(r.state('bm_1').status).toBe('ERROR')
  })

  it('cancelar pedidos pendentes e remover contas de clientes', async () => {
    let r = await run('cancelar-solicitacoes', ['bm_3', 'bm_1'], { quais: { mode: 'all' } })
    expect(db.get('bm_3').pending).toEqual([])
    expect(r.state('bm_3').message).toBe('1 pedido(s) cancelado(s)')
    expect(r.state('bm_1').log.at(-1).level).toBe('skip')
    r = await run('remover-clientes', ['bm_1'], { quais: { mode: 'id', text: 'act_1003' } })
    expect(db.get('act_1003').partners).toEqual([])
    expect(r.rows[0].client_accounts).toEqual([])
    db.get('bm_3_me').role = 'EMPLOYEE'
    r = await run('remover-clientes', ['bm_3'], { quais: { mode: 'all' } })
    expect(r.state('bm_3').status).toBe('ERROR')
    expect(db.get('act_1001').partners).toHaveLength(1)
  })

  it('criar pixel e usuário do sistema', async () => {
    let r = await run('criar-pixel', ['bm_2'], { nomes: { text: 'Pixel Vita — Site novo' } })
    const px = db.all('pixel', (p) => p.name === 'Pixel Vita — Site novo')
    expect(px).toHaveLength(1)
    expect(px[0].owner_business.id).toBe('bm_2')
    expect(r.rows[0].pixels.some((p) => p.id === px[0].id)).toBe(true)
    db.get('bm_1_me').role = 'EMPLOYEE'
    r = await run('criar-pixel', ['bm_1'], { nomes: { text: 'X' } })
    expect(r.state('bm_1').status).toBe('ERROR')
    r = await run('criar-usuario-sistema', ['bm_3', 'bm_2'], { nome: 'Automação', papel: 'EMPLOYEE' })
    expect(db.all('system_user', (u) => u.business_id === 'bm_3').map((u) => u.name)).toContain('Automação')
    expect(r.state('bm_2').status).toBe('ERROR') // sem aplicativo no BM
    expect(r.state('bm_2').message).toMatch(/aplicativo/)
    r = await run('criar-usuario-sistema', ['bm_1'], { nome: 'Outro admin', papel: 'ADMIN' })
    expect(r.state('bm_1').status).toBe('ERROR')
  })

  it('grupo de ativos: cria com contas e Páginas próprias', async () => {
    let r = await run('grupo-ativos', ['bm_3'], { nome: 'Prisma — Cursos', contas: true, paginas: true })
    const g = db.all('business_asset_group', (x) => x.business_id === 'bm_3')[0]
    expect(g.adaccounts.sort()).toEqual(['act_1004', 'act_1005'])
    expect(g.pages).toEqual(['pg_3'])
    expect(r.state('bm_3').message).toMatch(/com 3 ativo/)
    await expect(run('grupo-ativos', ['bm_3'], { nome: '' })).rejects.toThrow(/config inválida/)
  })
})
