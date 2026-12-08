import { describe, it, expect, beforeEach } from 'vitest'
import { setup, runUtility } from '../harness.js'
import resources from '../../src/resources/camp/index.js'
import { period } from '../../src/resources/camp/metrics.js'
import { parseDate } from '../../src/resources/camp/utilities.js'
import { cellText } from '../../src/core/exportData.js'

const [camp, adsets, adsitems] = resources
let db, api
beforeEach(() => { ({ db, api } = setup()); period.set('last_7d') })
const run = (res, id, rows, cfg) => runUtility(res, id, rows, cfg, { api })

describe('camp: recursos e carga', () => {
  it('exporta 3 recursos em abas, com período na barra', () => {
    expect(resources.map((r) => r.id)).toEqual(['camp', 'adsets', 'adsitems'])
    expect(resources.every((r) => r.tabGroup === 'camp')).toBe(true)
    expect(camp.nav).toMatchObject({ group: 'Anúncios', label: 'Campanhas', order: 20 })
    expect(camp.replaces).toBe('campaigns')
    expect(camp.toolbar.period.options.map((o) => o.value)).toEqual(['today', 'yesterday', 'last_7d', 'last_14d', 'last_30d', 'this_month', 'last_month', 'maximum'])
    for (const r of resources) for (const u of r.utilities) expect(u.title && u.description && u.guide).toBeTruthy()
  })

  for (const [res, count, first] of [[camp, 7, 'c_1'], [adsets, 5, 'as_1'], [adsitems, 5, 'ad_1']]) {
    it(`${res.id}: carrega de todas as contas e todas as colunas calculam`, async () => {
      const rows = await res.load(api)
      expect(rows).toHaveLength(count)
      const row = rows.find((r) => r.id === first)
      expect(row.account.name).toBe('Loja Aurora — Principal')
      expect(row.ins.spend).toBeGreaterThan(0)
      expect(row.insights).toBeUndefined()
      for (const r of rows) for (const c of res.columns) expect(() => cellText(c, r)).not.toThrow()
      for (const r of rows) for (const o of res.copyOptions) expect(() => o.get(r)).not.toThrow()
      for (const r of rows) for (const f of res.filters) for (const o of f.options) expect(typeof f.test(r, o.value)).toBe('boolean')
    })
  }

  it('métricas e resultado por objetivo (últimos 7 dias = valores semeados)', async () => {
    const rows = await camp.load(api)
    const c1 = rows.find((r) => r.id === 'c_1')
    expect(c1.ins.spend).toBe(74230)
    expect(c1.ins.results).toBe(38)
    expect(c1.ins.cpr).toBe(Math.round(74230 / 38))
    expect(cellText(camp.columns.find((c) => c.id === 'result_type'), c1)).toBe('Compras')
    const c7 = rows.find((r) => r.id === 'c_7')
    expect(c7.ins.results).toBe(88)
    expect(c7.account.currency).toBe('USD')
    expect(rows.find((r) => r.id === 'c_3').ins.result_type).toBe('landing_page_view')
    expect(cellText(camp.columns.find((c) => c.id === 'account'), c1)).toBe('Loja Aurora — Principal')
    expect(camp.filters.find((f) => f.id === 'conta').options).toHaveLength(5)
  })

  it('anúncios e conjuntos trazem conta, campanha e conjunto', async () => {
    const ads = await adsitems.load(api)
    const ad = ads.find((r) => r.id === 'ad_5')
    expect(ad).toMatchObject({ adset_name: 'Aberto — Brasil 18-55', campaign_id: 'c_6', campaign_name: '[VENDAS] Perpétuo — Vídeo depoimento', objective: 'OUTCOME_SALES' })
    expect(ad.ins.video_views).toBeGreaterThan(0)
    const sets = await adsets.load(api)
    expect(sets.find((r) => r.id === 'as_3').campaign_budget).toBe(true)
    expect(sets.find((r) => r.id === 'as_2').bid_amount).toBe('2500')
  })

  it('o período muda os números; hoje não traz quem está pausado', async () => {
    const s7 = (await camp.load(api)).find((r) => r.id === 'c_1').ins.spend
    period.set('last_30d')
    const rows = await camp.load(api)
    expect(rows.find((r) => r.id === 'c_1').ins.spend).toBeGreaterThan(s7 * 3)
    expect(rows[0].period).toBe('last_30d')
    period.set('today')
    const today = await camp.load(api)
    expect(today.find((r) => r.id === 'c_3').ins).toBeNull()
    expect(cellText(camp.columns.find((c) => c.id === 'spend'), today.find((r) => r.id === 'c_3'))).toBe('')
  })

  it('não mexe nos insights semeados usados pela Visão geral', async () => {
    await camp.load(api)
    expect(db.get('c_1').insights.data[0].spend).toBe('742.3')
  })

  it('recarregar informações: configuração e métricas de uma linha', async () => {
    const [row] = (await camp.load(api)).filter((r) => r.id === 'c_2')
    db.get('c_2').name = 'Mudou fora'
    const patch = await camp.reloadInfo(api, row, ['config', 'metricas'])
    expect(patch.name).toBe('Mudou fora')
    expect(patch.ins.spend).toBe(198050)
    expect(patch.type).toBeUndefined()
  })

  it('erro na carga: uma conta sem permissão não derruba as outras', async () => {
    db.remove('act_1005')
    db.add('adaccount', { id: 'act_1005', name: 'Sem acesso', currency: 'USD' })
    const rows = await camp.load(api)
    expect(rows.some((r) => r.id === 'c_1')).toBe(true)
  })
})

describe('camp: utilitários de status', () => {
  it('pausar 2 campanhas e pular a que já está pausada', async () => {
    const r = await run(camp, 'pausar', ['c_1', 'c_2', 'c_3'])
    expect(db.get('c_1').status).toBe('PAUSED')
    expect(db.get('c_2').effective_status).toBe('PAUSED')
    expect(r.state('c_1').message).toBe('Pausado')
    expect(r.state('c_3').log.at(-1).level).toBe('skip')
    expect(r.rows[0].status).toBe('PAUSED')
  })
  it('pausar: objeto apagado fora do app dá erro', async () => {
    const rows = await camp.load(api)
    db.remove('c_2')
    const res = await import('../../src/core/runner.js').then(({ startRun }) => startRun({ api, rows: rows.filter((x) => x.id === 'c_2'), rowId: (x) => x.id, steps: [{ util: camp.utilities.find((u) => u.id === 'pausar'), cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done)
    expect(res.states.get('c_2').status).toBe('ERROR')
    expect(res.states.get('c_2').message).toMatch(/não existe/)
  })
  it('ativar: liga o pausado e recusa o arquivado', async () => {
    db.get('c_2').status = 'ARCHIVED'
    const r = await run(camp, 'ativar', ['c_3', 'c_2'])
    expect(db.get('c_3').status).toBe('ACTIVE')
    expect(r.state('c_3').message).toBe('Ativado')
    expect(r.state('c_2').status).toBe('ERROR')
    expect(db.get('c_2').status).toBe('ARCHIVED')
  })
  it('arquivar conjunto e anúncio; pular quem já está arquivado', async () => {
    let r = await run(adsets, 'arquivar', ['as_2'])
    expect(db.get('as_2').status).toBe('ARCHIVED')
    r = await run(adsets, 'arquivar', ['as_2'])
    expect(r.state('as_2').log.at(-1).level).toBe('skip')
    r = await run(adsitems, 'arquivar', ['ad_2'])
    expect(db.get('ad_2').effective_status).toBe('ARCHIVED')
  })
  it('excluir campanha leva conjuntos e anúncios; segunda vez dá erro', async () => {
    const rows = await camp.load(api)
    const r = await run(camp, 'excluir', ['c_1'])
    expect(r.state('c_1').message).toBe('Excluído')
    expect(db.get('c_1')).toBeUndefined()
    expect(db.get('as_1')).toBeUndefined()
    expect(db.get('ad_2')).toBeUndefined()
    const { startRun } = await import('../../src/core/runner.js')
    const again = await startRun({ api, rows: rows.filter((x) => x.id === 'c_1'), rowId: (x) => x.id, steps: [{ util: camp.utilities.find((u) => u.id === 'excluir'), cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(again.states.get('c_1').status).toBe('ERROR')
  })
  it('excluir anúncio', async () => {
    await run(adsitems, 'excluir', ['ad_3'])
    expect(db.get('ad_3')).toBeUndefined()
    expect(db.get('as_2')).toBeDefined()
  })
})

describe('camp: renomear', () => {
  it('lista, localizar/substituir e prefixo', async () => {
    await run(camp, 'renomear', ['c_1', 'c_2'], { modo: 'lista', nomes: { text: 'Verão A\nVerão B' } })
    expect(db.get('c_1').name).toBe('Verão A')
    expect(db.get('c_2').name).toBe('Verão B')
    const r = await run(adsets, 'renomear', ['as_1', 'as_3'], { modo: 'substituir', buscar: 'brasil', trocar: 'BR' })
    expect(db.get('as_3').name).toBe('Advantage+ — BR')
    expect(r.state('as_1').log.at(-1).level).toBe('skip')
    await run(adsitems, 'renomear', ['ad_1'], { modo: 'afixo', prefixo: '[T] ', sufixo: '' })
    expect(db.get('ad_1').name).toBe('[T] Carrossel 5 looks')
  })
  it('erro: nome que ficaria vazio e configuração incompleta', async () => {
    const r = await run(adsitems, 'renomear', ['ad_4'], { modo: 'substituir', buscar: 'Dinâmico catálogo', trocar: '' })
    expect(r.state('ad_4').status).toBe('ERROR')
    expect(db.get('ad_4').name).toBe('Dinâmico catálogo')
    await expect(run(camp, 'renomear', ['c_1'], { modo: 'substituir', buscar: '' })).rejects.toThrow(/config inválida/)
  })
})

describe('camp: orçamento', () => {
  it('aumenta em %, respeita teto e pula quem não tem orçamento', async () => {
    const r = await run(camp, 'orcamento', ['c_1', 'c_2'], { modo: 'mais_pct', pct: 20, teto: 320 })
    expect(db.get('c_1').daily_budget).toBe('18000')
    expect(db.get('c_2').daily_budget).toBe('32000')
    expect(r.state('c_2').message).toMatch(/teto/)
    const s = await run(adsets, 'orcamento', ['as_3'], { modo: 'fixo', valor: 100 })
    expect(s.state('as_3').log.at(-1).level).toBe('skip')
  })
  it('diminuir em valor com piso; valor fixo em conjunto', async () => {
    await run(adsets, 'orcamento', ['as_1'], { modo: 'menos_valor', valor: 100, piso: 10 })
    expect(db.get('as_1').daily_budget).toBe('1000')
    await run(adsets, 'orcamento', ['as_4'], { modo: 'fixo', valor: 95.5 })
    expect(db.get('as_4').daily_budget).toBe('9550')
  })
  it('erro: abaixo do mínimo da conta, zerado, ou configuração inválida', async () => {
    let r = await run(camp, 'orcamento', ['c_3'], { modo: 'fixo', valor: 2 })
    expect(r.state('c_3').status).toBe('ERROR')
    expect(r.state('c_3').message).toMatch(/mínimo/)
    expect(db.get('c_3').daily_budget).toBe('5000')
    r = await run(camp, 'orcamento', ['c_3'], { modo: 'menos_valor', valor: 50 })
    expect(r.state('c_3').message).toMatch(/zerado/)
    await expect(run(camp, 'orcamento', ['c_3'], { modo: 'menos_pct', pct: 100 })).rejects.toThrow(/config inválida/)
  })
})

describe('camp: lance', () => {
  it('campanha com orçamento troca a estratégia; conjunto recebe limite', async () => {
    let r = await run(camp, 'lance', ['c_2'], { estrategia: 'COST_CAP' })
    expect(db.get('c_2').bid_strategy).toBe('COST_CAP')
    r = await run(adsets, 'lance', ['as_1'], { estrategia: 'LOWEST_COST_WITH_BID_CAP', valor: 12.5 })
    expect(db.get('as_1').bid_amount).toBe(1250)
    expect(db.get('as_1').bid_strategy).toBe('LOWEST_COST_WITH_BID_CAP')
    expect(r.state('as_1').message).toMatch(/12,50/)
    r = await run(adsets, 'lance', ['as_4'], { estrategia: 'LOWEST_COST_WITH_MIN_ROAS', roas: 2.5 })
    expect(db.get('as_4').bid_constraints).toEqual({ roas_average_floor: 25000 })
  })
  it('erro: conjunto de campanha com orçamento e estratégia diferente; config sem valor', async () => {
    const r = await run(adsets, 'lance', ['as_3'], { estrategia: 'COST_CAP', valor: 30 })
    expect(r.state('as_3').status).toBe('ERROR')
    expect(r.state('as_3').message).toMatch(/mude a estratégia na campanha/)
    await expect(run(adsets, 'lance', ['as_3'], { estrategia: 'COST_CAP', valor: '' })).rejects.toThrow(/config inválida/)
  })
})

describe('camp: datas de conjuntos', () => {
  it('prorroga, define e remove o término', async () => {
    const before = new Date(db.get('as_4').end_time).getTime()
    let r = await run(adsets, 'datas', ['as_4'], { inicio_acao: 'manter', fim_acao: 'prorrogar', dias: 10 })
    expect(new Date(db.get('as_4').end_time).getTime() - before).toBe(10 * 86400e3)
    expect(r.state('as_4').message).toMatch(/^Término/)
    r = await run(adsets, 'datas', ['as_1'], { inicio_acao: 'manter', fim_acao: 'definir', fim: '31/12/2099 23:00' })
    expect(new Date(db.get('as_1').end_time).getFullYear()).toBe(2099)
    r = await run(adsets, 'datas', ['as_4'], { inicio_acao: 'manter', fim_acao: 'remover' })
    expect(db.get('as_4').end_time).toBe(0)
  })
  it('erro: término no passado, início de conjunto já iniciado, data inválida', async () => {
    let r = await run(adsets, 'datas', ['as_1'], { inicio_acao: 'manter', fim_acao: 'definir', fim: '01/01/2020' })
    expect(r.state('as_1').status).toBe('ERROR')
    r = await run(adsets, 'datas', ['as_1'], { inicio_acao: 'definir', inicio: '01/01/2099', fim_acao: 'manter' })
    expect(r.state('as_1').message).toMatch(/já começou/)
    await expect(run(adsets, 'datas', ['as_1'], { inicio_acao: 'manter', fim_acao: 'definir', fim: '31/02/2099' })).rejects.toThrow(/config inválida/)
    expect(parseDate('2099-01-05')).toBeInstanceOf(Date)
    expect(parseDate('xx')).toBeNull()
  })
})

describe('camp: duplicar', () => {
  it('campanha com conjuntos e anúncios, pausada e com sufixo', async () => {
    const r = await run(camp, 'duplicar', ['c_1'], { quantidade: 2, status: 'PAUSED', sufixo: ' (2)', profundo: true })
    expect(r.state('c_1').message).toMatch(/^2 cópia\(s\)/)
    const copies = db.all('campaign', (c) => c.name === '[VENDAS] Coleção Verão — ABO (2)')
    expect(copies).toHaveLength(2)
    expect(copies[0].status).toBe('PAUSED')
    const sets = db.all('adset', (s) => s.campaign_id === copies[0].id)
    expect(sets).toHaveLength(2)
    expect(db.all('ad', (a) => a.adset_id === sets[0].id)).toHaveLength(2)
    expect(copies[0].insights).toBeUndefined()
    const rows = await camp.load(api)
    expect(rows).toHaveLength(9)
    expect(rows.find((x) => x.id === copies[0].id).ins).toBeNull()
  })
  it('conjunto para outra campanha e anúncio para outro conjunto', async () => {
    await run(adsets, 'duplicar', ['as_1'], { destino: 'c_3', profundo: false, sufixo: '' })
    const s = db.all('adset', (x) => x.campaign_id === 'c_3')
    expect(s).toHaveLength(1)
    expect(s[0].name).toBe('Mulheres 25-44 — Interesses moda')
    await run(adsitems, 'duplicar', ['ad_1'], { destino: 'as_2', status: 'INHERITED_FROM_SOURCE' })
    const a = db.all('ad', (x) => x.adset_id === 'as_2' && x.name.endsWith('Cópia'))
    expect(a[0].status).toBe('ACTIVE')
  })
  it('erro: conta com pagamento pendente e destino de outra conta', async () => {
    let r = await run(camp, 'duplicar', ['c_5'], {})
    expect(r.state('c_5').status).toBe('ERROR')
    expect(r.state('c_5').message).toMatch(/pagamento pendente/)
    r = await run(adsitems, 'duplicar', ['ad_1'], { destino: 'as_5' })
    expect(r.state('ad_1').message).toMatch(/outra conta/)
  })
})

describe('camp: regras', () => {
  it('pausar se gastou e não converteu', async () => {
    const r = await run(camp, 'regra-gasto', ['c_1', 'c_6', 'c_3'], { periodo: 'grade', gasto: 500, resultados: 20 })
    expect(db.get('c_6').status).toBe('PAUSED') // R$ 1.105 e 19 resultados
    expect(db.get('c_1').status).toBe('ACTIVE') // 38 resultados
    expect(r.state('c_1').message).toMatch(/^Mantido/)
    expect(r.state('c_3').message).toBe('Não está ativo')
  })
  it('regra de gasto: erro quando a métrica não pode ser lida', async () => {
    const rows = await camp.load(api)
    db.remove('c_2')
    const { startRun } = await import('../../src/core/runner.js')
    const util = camp.utilities.find((u) => u.id === 'regra-gasto')
    const res = await startRun({ api, rows: rows.filter((x) => x.id === 'c_2'), rowId: (x) => x.id, steps: [{ util, cfg: { periodo: 'grade', gasto: 1, resultados: 1 } }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('c_2').status).toBe('ERROR')
  })
  it('CPA: pausa caro, ativa barato, mantém no meio', async () => {
    db.get('ad_3').status = 'PAUSED' // R$ 341,10 / 16 = 21,32
    const r = await run(adsitems, 'regra-cpa', ['ad_1', 'ad_2', 'ad_3', 'ad_5'], { periodo: 'grade', acao: 'ambos', cpa_max: 30, cpa_meta: 22, gasto_min: '' })
    expect(db.get('ad_5').status).toBe('PAUSED') // 1105/19 = 58,16
    expect(db.get('ad_3').status).toBe('ACTIVE')
    expect(r.state('ad_3').message).toMatch(/^Ativado/)
    expect(db.get('ad_1').status).toBe('ACTIVE') // 220,4/13 = 16,95
    expect(r.state('ad_1').message).toMatch(/^Mantido/)
  })
  it('CPA: sem resultado conta como caro; gasto mínimo evita decidir; config inválida', async () => {
    period.set('last_7d')
    db.get('c_3').status = 'ACTIVE'
    let r = await run(camp, 'regra-cpa', ['c_3'], { periodo: 'last_7d', acao: 'pausar', cpa_max: 1000, gasto_min: '' })
    // tráfego: resultado = visualizações da página → barato, mantém
    expect(r.state('c_3').message).toMatch(/^Mantido/)
    r = await run(camp, 'regra-cpa', ['c_1'], { periodo: 'grade', acao: 'pausar', cpa_max: 1, gasto_min: 5000 })
    expect(r.state('c_1').message).toMatch(/Gasto baixo/)
    expect(db.get('c_1').status).toBe('ACTIVE')
    await expect(run(camp, 'regra-cpa', ['c_1'], { acao: 'ambos', cpa_max: 10, cpa_meta: 20 })).rejects.toThrow(/config inválida/)
  })
})

describe('camp: recarregar métricas', () => {
  it('lê o período atual e atualiza a linha', async () => {
    period.set('last_14d')
    const r = await run(camp, 'recarregar', ['c_2', 'c_3'])
    expect(r.rows[0].ins.spend).toBeGreaterThan(198050)
    expect(r.state('c_2').message).toMatch(/^Últimos 14 dias/)
  })
  it('erro: objeto que não existe mais', async () => {
    const rows = await adsets.load(api)
    db.remove('as_2')
    const { startRun } = await import('../../src/core/runner.js')
    const res = await startRun({ api, rows: rows.filter((x) => x.id === 'as_2'), rowId: (x) => x.id, steps: [{ util: adsets.utilities.find((u) => u.id === 'recarregar'), cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('as_2').status).toBe('ERROR')
  })
})

describe('camp: mock', () => {
  it('insights recusam date_preset inválido e level inválido', async () => {
    await expect(api.get('act_1001/insights', { level: 'campaign', date_preset: 'ontem' })).rejects.toThrow(/date_preset/)
    await expect(api.get('act_1001/insights', { level: 'xx', date_preset: 'today' })).rejects.toThrow(/level/)
    const acc = await api.get('act_1001/insights', { date_preset: 'last_7d' })
    expect(Number(acc.data[0].spend)).toBeCloseTo(742.3 + 1980.5 + 120.8, 1)
  })
})
