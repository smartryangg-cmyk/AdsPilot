import { describe, it, expect, beforeEach } from 'vitest'
import { setup, runUtility } from '../harness.js'
import resource from '../../src/resources/pixels/index.js'
import { cellText } from '../../src/core/exportData.js'
import { sha256 } from '../../src/resources/pixels/data.js'

let db, api
beforeEach(() => { ({ db, api } = setup()) })
const run = (id, rows, cfg) => runUtility(resource, id, rows, cfg, { api })
const util = (id) => resource.utilities.find((u) => u.id === id)

describe('pixels', () => {
  it('carrega sem duplicar, junta contas e todas as colunas calculam', async () => {
    const rows = await resource.load(api)
    expect(rows.map((r) => r.id).sort()).toEqual(['px_1', 'px_11', 'px_12', 'px_13', 'px_3', 'px_4'])
    const px1 = rows.find((r) => r.id === 'px_1')
    expect(px1.accounts.map((a) => a.id)).toEqual(['act_1001', 'act_1002'])
    expect(px1.found_in.map((a) => a.id)).toEqual(['act_1001', 'act_1002'])
    expect(px1.owner_business).toEqual({ id: 'bm_1', name: 'Aurora Comércio' })
    expect(px1.agencies.map((a) => a.id)).toEqual(['bm_3'])
    expect(px1.ev7d).toBe(48210 + 20114 + 3120 + 1402 + 412)
    expect(px1.ev24).toBeGreaterThan(0)
    expect(px1.ev24).toBeLessThan(px1.ev7d)
    expect(px1.top_events[0]).toEqual({ event: 'PageView', count: 48210 })
    expect(px1.my_user).toBe('bm_1_me')
    const st = Object.fromEntries(rows.map((r) => [r.id, resource.columns.find((c) => c.id === 'status').value(r)]))
    expect(st).toEqual({ px_1: 'Ativo', px_3: 'Sem eventos recentes', px_4: 'Ativo', px_11: 'Nunca disparou', px_12: 'Sem eventos recentes', px_13: 'Ativo' })
    expect(rows.find((r) => r.id === 'px_3').ev24).toBe(0)
    for (const r of rows) for (const c of resource.columns) expect(() => cellText(c, r)).not.toThrow()
    for (const r of rows) for (const o of resource.copyOptions) expect(() => o.get(r)).not.toThrow()
    for (const r of rows) for (const f of resource.filters) for (const o of f.options) expect(typeof f.test(r, o.value)).toBe('boolean')
    expect(resource.copyOptions.find((o) => o.id === 'codigo').get(px1)).toContain("fbq('init', 'px_1')")
    expect(rows.filter((r) => resource.filters[0].test(r, 'nunca')).map((r) => r.id)).toEqual(['px_11'])
  })

  it('recarregar informações devolve só campos da linha', async () => {
    const rows = await resource.load(api)
    const row = rows.find((r) => r.id === 'px_1')
    db.get('px_1').name = 'Outro nome'
    const patch = await resource.reloadInfo(api, row, ['dados'])
    expect(patch.name).toBe('Outro nome')
    expect(patch.stats).toBeUndefined()
    expect(patch.id).toBeUndefined()
    const all = await resource.reloadInfo(api, row, [])
    expect(all.accounts).toHaveLength(2)
  })

  it('verificar: situação e eventos; erro em pixel inexistente', async () => {
    db.get('px_11').last_fired_time = new Date().toISOString()
    const r = await run('verificar', ['px_1', 'px_11', 'px_3'])
    expect(r.state('px_1').message).toMatch(/^Ativo · [\d.]+ evento\(s\) em 24 h/)
    expect(r.state('px_3').message).toBe('Sem eventos recentes · 0 evento(s) em 24 h')
    expect(r.rows.find((x) => x.id === 'px_11').last_fired_time).toBeTruthy()
    const rows = await resource.load(api)
    db.remove('px_4')
    const { startRun } = await import('../../src/core/runner.js')
    const res = await startRun({ api, rows: rows.filter((x) => x.id === 'px_4'), rowId: (x) => x.id, steps: [{ util: util('verificar'), cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('px_4').status).toBe('ERROR')
  })

  it('renomear: aplica e falha sem permissão de edição', async () => {
    const r = await run('renomear', ['px_1', 'px_12'], { nomes: { text: 'Pixel Loja\nPixel Lançamento' }, numerar: true })
    expect(db.get('px_1').name).toBe('Pixel Loja 1')
    expect(r.state('px_1').message).toBe('Renomeado para “Pixel Loja 1”')
    expect(r.state('px_12').status).toBe('ERROR')
    expect(r.state('px_12').message).toMatch(/permissão/)
    expect(db.get('px_12').name).toBe('Pixel Prisma — Lançamento 2024')
  })

  it('nota: grava e apaga localmente', async () => {
    let r = await run('nota', ['px_3'], { texto: 'cliente Vita' })
    expect(r.rows[0].note).toBe('cliente Vita')
    r = await run('nota', ['px_3'], { texto: '' })
    expect(r.state('px_3').message).toBe('Nota apagada')
  })

  it('compartilhar com contas: aceita act_, recusa conta fora do alcance do BM', async () => {
    const r = await run('compartilhar-contas', ['px_1'], { contas: 'act_1003\n1004\n1002' })
    expect(db.get('px_1').shared_accounts).toEqual(['act_1001', 'act_1002', 'act_1003'])
    expect(r.state('px_1').status).toBe('ERROR')
    expect(r.state('px_1').message).toMatch(/Compartilhado com 1 conta\(s\), 1 falha/)
    expect(r.rows[0].accounts.map((a) => a.id)).toContain('act_1003')
    // e aparece na carga pela conta nova
    expect((await resource.load(api)).find((x) => x.id === 'px_1').found_in.map((a) => a.id)).toContain('act_1003')
    expect(Object.keys(util('compartilhar-contas').validate({ contas: 'abc' }))).toEqual(['contas'])
  })

  it('remover contas: respeita exceções e preserva a conta que criou', async () => {
    db.get('px_1').shared_accounts.push('act_1003')
    let r = await run('remover-contas', ['px_1'], { quais: { mode: 'all', text: '', except: 'Clínica' } })
    expect(db.get('px_1').shared_accounts).toEqual(['act_1001', 'act_1003'])
    expect(r.state('px_1').message).toBe('1 conta(s) removida(s)')
    r = await run('remover-contas', ['px_3'], { quais: { mode: 'all', text: '', except: '' } })
    expect(r.state('px_3').log.at(-1).level).toBe('skip')
    db.get('px_12').shared_accounts.push('act_1005')
    r = await run('remover-contas', ['px_12'], { quais: { mode: 'id', text: '1005', except: '' } })
    expect(r.state('px_12').status).toBe('ERROR')
    expect(db.get('px_12').shared_accounts).toContain('act_1005')
  })

  it('BM parceiro: compartilha, recusa BM inexistente e remove por nome', async () => {
    let r = await run('parceiro', ['px_4'], { bms: 'bm_1\nbm_404\nbm_3', nivel: 'analyze' })
    expect(db.get('px_4').partner_bms).toEqual([{ id: 'bm_1', name: 'Aurora Comércio', permitted_tasks: ['ANALYZE'] }])
    expect(r.state('px_4').status).toBe('ERROR')
    expect(r.rows[0].agencies.map((a) => a.id)).toEqual(['bm_1'])
    r = await run('remover-parceiro', ['px_4', 'px_3'], { quais: { mode: 'name', text: 'aurora', except: '' } })
    expect(db.get('px_4').partner_bms).toHaveLength(0)
    expect(r.state('px_3').log.at(-1).level).toBe('skip')
  })

  it('pessoas: atribui do BM dono e remove preservando você', async () => {
    let r = await run('atribuir-pessoas', ['px_4'], { pessoas: 'bm_3_u2\nbm_1_u1', nivel: 'advertise' })
    expect(db.get('px_4').assigned.find((a) => a.user === 'bm_3_u2').tasks).toEqual(['ADVERTISE', 'ANALYZE'])
    expect(r.state('px_4').message).toMatch(/1 pessoa\(s\).*1 falha/)
    r = await run('remover-pessoas', ['px_4'], { quem: { mode: 'all', text: '', except: 'Carlos' } })
    expect(db.get('px_4').assigned.map((a) => a.user).sort()).toEqual(['bm_3_me', 'bm_3_u4'])
  })

  it('correspondência avançada: liga, pula quando já está e falha sem permissão', async () => {
    const r = await run('correspondencia', ['px_3', 'px_1', 'px_12'], { acao: 'ligar' })
    expect(db.get('px_3').enable_automatic_matching).toBe(true)
    expect(db.get('px_3').automatic_matching_fields).toContain('em')
    expect(r.state('px_12').status).toBe('ERROR')
    const r2 = await run('correspondencia', ['px_3'], { acao: 'ligar' })
    expect(r2.state('px_3').log.at(-1).level).toBe('skip')
    await run('correspondencia', ['px_3'], { acao: 'desligar' })
    expect(db.get('px_3').enable_automatic_matching).toBe(false)
  })

  it('evento de teste: dados do usuário com hash SHA-256 e erro sem permissão', async () => {
    const r = await run('evento-teste', ['px_1', 'px_12'], { codigo: 'TEST123', evento: 'Purchase', email: ' Cliente@Loja.example ', telefone: '+55 (11) 99999-0000', valor: 99.9, moeda: 'brl' })
    expect(r.state('px_1').message).toBe('Purchase recebido (código TEST123)')
    const ev = db.get('px_1').test_events[0]
    expect(ev.test_event_code).toBe('TEST123')
    expect(ev.user_data.em).toEqual([await sha256('cliente@loja.example')])
    expect(ev.user_data.ph).toEqual([await sha256('5511999990000')])
    expect(ev.custom_data).toEqual({ value: 99.9, currency: 'BRL' })
    expect(r.state('px_12').status).toBe('ERROR')
    expect(Object.keys(util('evento-teste').validate({ evento: 'Purchase', valor: '' }))).toEqual(['valor'])
    await expect(run('evento-teste', ['px_1'], { codigo: '' })).rejects.toThrow(/config inválida/)
  })

  it('criar pixel: uma vez, na primeira linha; recusa conta desativada', async () => {
    const r = await run('criar', ['px_1', 'px_3'], { destinos: 'act_1002 | Pixel Blog 2\nact_1004\nact_1002', nome: 'Padrão' })
    const created = db.all('pixel', (p) => p.name === 'Pixel Blog 2')
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ account_id: 'act_1002', owner_business: { id: 'bm_1', name: 'Aurora Comércio' } })
    expect(r.state('px_1').status).toBe('ERROR')
    expect(r.state('px_1').message).toMatch(/1 pixel\(s\) criado\(s\).*1 falha/)
    expect(r.state('px_3').log.at(-1).level).toBe('skip')
    expect((await resource.load(api)).some((x) => x.name === 'Pixel Blog 2')).toBe(true)
  })

  it('copiar código base: busca o código e falha quando a Meta não devolve', async () => {
    const rows = await resource.load(api)
    db.remove('px_3')
    const { startRun } = await import('../../src/core/runner.js')
    const res = await startRun({ api, rows: rows.filter((x) => x.id === 'px_3'), rowId: (x) => x.id, steps: [{ util: util('codigo'), cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('px_3').status).toBe('ERROR')
    const r = await run('codigo', ['px_1', 'px_4'])
    expect(r.state('px_1').status).toBe('FINISHED')
    expect(r.rows[0].code).toContain("fbq('init', 'px_1')")
    expect(r.state('px_4').message).toMatch(/2 no total|copie pelo menu/)
  })

  it('pixel criado pelo BM aparece completo na carga (depende das rotas de BM do módulo bm)', async () => {
    const created = await api.post('bm_2/adspixels', { name: 'Pixel só do BM' }).catch(() => null)
    if (!created) return // rotas de business ausentes: a carga segue só com as contas
    const { id } = created
    const row = (await resource.load(api)).find((x) => x.id === id)
    expect(row).toMatchObject({ name: 'Pixel só do BM', owner_business: { id: 'bm_2' }, accounts: [] })
    expect(resource.columns.find((c) => c.id === 'status').value(row)).toBe('Nunca disparou')
    const r = await run('codigo', [id])
    expect(r.rows[0].code).toContain(`fbq('init', '${id}')`)
  })

  it('declara o que ficou de fora', () => {
    expect(resource.unavailable.length).toBeGreaterThan(0)
    for (const u of resource.unavailable) expect(['api', 'escopo']).toContain(u.reason)
    expect(resource.utilities.filter((u) => u.danger).map((u) => u.id)).toEqual(['remover-contas', 'remover-parceiro', 'remover-pessoas'])
  })
})
