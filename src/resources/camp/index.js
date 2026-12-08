// Recursos: campanhas, conjuntos e anúncios de todas as contas do token (abas da mesma tela).
import { mapLimit, soft } from '../shared.js'
import { adColumns, adsetColumns, campaignColumns } from './columns.jsx'
import { ATTRIBUTION, INSIGHT_FIELDS, fetchInsights, parseInsights, period } from './metrics.js'
import { adUtilities, adsetUtilities, campaignUtilities } from './utilities.js'

const ACCOUNT_FIELDS = 'id,account_id,name,currency,account_status,min_daily_budget'
const CAMPAIGN_FIELDS = 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,budget_remaining,bid_strategy,start_time,stop_time,created_time'
const ADSET_FIELDS = 'id,name,status,effective_status,campaign_id,daily_budget,lifetime_budget,budget_remaining,bid_strategy,bid_amount,optimization_goal,billing_event,start_time,end_time,created_time'
const AD_FIELDS = 'id,name,status,effective_status,adset_id,campaign_id,creative{id},created_time'

// contas vistas na última carga (alimenta o filtro "Conta")
let accountOptions = []

const clean = (o) => { const x = { ...o }; delete x.type; delete x.insights; return x }

/**
 * Carga de um nível em todas as contas. Para cada conta: itens do nível + Insights do período
 * em uma chamada só (GET /act_{id}/insights?level=...), com janela de atribuição fixa.
 */
async function loadLevel(api, level, { signal } = {}) {
  const preset = period.get()
  const accounts = await api.list('me/adaccounts', { fields: ACCOUNT_FIELDS }, { signal })
  accountOptions = accounts.map((a) => ({ value: a.id, label: a.name }))
  const edge = { campaign: 'campaigns', adset: 'adsets', ad: 'ads' }[level]
  const fields = { campaign: CAMPAIGN_FIELDS, adset: ADSET_FIELDS, ad: AD_FIELDS }[level]
  const errors = []
  const perAccount = await mapLimit(accounts, 3, async (acc) => {
    const account = { id: acc.id, account_id: acc.account_id, name: acc.name, currency: acc.currency, account_status: acc.account_status, min_daily_budget: acc.min_daily_budget }
    const [items, insights, camps, sets] = await Promise.all([
      api.list(`${acc.id}/${edge}`, { fields }, { signal }).catch((e) => { errors.push(e); return [] }),
      soft(api.list(`${acc.id}/insights`, { level, date_preset: preset, fields: INSIGHT_FIELDS, action_attribution_windows: ATTRIBUTION }, { signal, max: 5000 }), []),
      level === 'campaign' ? null : soft(api.list(`${acc.id}/campaigns`, { fields: 'id,name,objective,daily_budget,lifetime_budget,bid_strategy' }, { signal }), []),
      level === 'ad' ? soft(api.list(`${acc.id}/adsets`, { fields: 'id,name,campaign_id' }, { signal }), []) : null,
    ])
    const insBy = new Map(insights.map((i) => [i[`${level}_id`], i]))
    const campBy = new Map((camps || []).map((c) => [c.id, c]))
    const setBy = new Map((sets || []).map((s) => [s.id, s]))
    return items.map((raw) => {
      const row = clean(raw)
      row.account = account
      if (level === 'ad') {
        const set = setBy.get(row.adset_id)
        row.adset_name = set?.name || ''
        row.campaign_id ||= set?.campaign_id
      }
      if (level !== 'campaign') {
        const camp = campBy.get(row.campaign_id)
        row.campaign_name = camp?.name || ''
        row.objective = camp?.objective
        if (level === 'adset') {
          // orçamento na campanha (CBO): a campanha tem orçamento e o conjunto não
          row.campaign_budget = (Number(camp?.daily_budget) > 0 || Number(camp?.lifetime_budget) > 0) && !(Number(row.daily_budget) > 0 || Number(row.lifetime_budget) > 0)
          if (row.campaign_budget && !row.bid_strategy) row.bid_strategy = camp.bid_strategy
        }
      }
      row.period = preset
      row.ins = parseInsights(insBy.get(row.id), row.objective)
      return row
    })
  })
  if (errors.length && errors.length === accounts.length) throw errors[0]
  return perAccount.flat()
}

async function reloadOne(api, row, groups, level, { signal } = {}) {
  const patch = {}
  if (!groups.length || groups.includes('config')) {
    const fields = { campaign: CAMPAIGN_FIELDS, adset: ADSET_FIELDS, ad: AD_FIELDS }[level]
    Object.assign(patch, clean(await api.get(row.id, { fields }, { signal })))
  }
  if (!groups.length || groups.includes('metricas')) {
    const preset = period.get()
    patch.ins = await fetchInsights(api, row.id, preset, patch.objective || row.objective, { signal })
    patch.period = preset
  }
  return patch
}

const filters = [
  { id: 'status', title: 'Status', options: [{ value: 'ACTIVE', label: 'Ativos' }, { value: 'PAUSED', label: 'Pausados' }, { value: 'ARCHIVED', label: 'Arquivados' }, { value: 'problema', label: 'Com problema na entrega' }],
    test: (r, v) => (v === 'problema' ? r.status === 'ACTIVE' && r.effective_status !== 'ACTIVE' : r.status === v) },
  { id: 'conta', title: 'Conta', get options() { return accountOptions }, test: (r, v) => r.account?.id === v },
  { id: 'gasto', title: 'Gasto no período', options: [{ value: 'com', label: 'Com gasto' }, { value: 'sem', label: 'Sem gasto' }], test: (r, v) => (v === 'com') === (r.ins?.spend > 0) },
]

const managerLink = (r, tab) => `https://adsmanager.facebook.com/adsmanager/manage/${tab}?act=${r.account?.account_id}&selected_${tab}_ids=${r.id}`
const baseCopy = (tab) => [
  { id: 'idnome', title: 'ID | Nome', get: (r) => `${r.id} | ${r.name}` },
  { id: 'nome', title: 'Nome', get: (r) => r.name },
  { id: 'conta', title: 'ID da conta | Nome da conta', get: (r) => (r.account ? `${r.account.account_id} | ${r.account.name}` : null) },
  { id: 'link', title: 'Link no Gerenciador de Anúncios', get: (r) => managerLink(r, tab) },
]
const reloadGroups = [{ id: 'config', title: 'Status, orçamento e datas' }, { id: 'metricas', title: 'Métricas do período' }]
const toolbar = { period }

const camp = {
  id: 'camp', tabGroup: 'camp', tabLabel: 'Campanhas', replaces: 'campaigns',
  title: 'Campanhas',
  subtitle: 'Campanhas, conjuntos e anúncios de todas as suas contas, com métricas do período escolhido',
  nav: { group: 'Anúncios', label: 'Campanhas', icon: '▶', order: 20 },
  exportName: 'campanhas',
  rowId: (r) => r.id,
  load: (api, opts) => loadLevel(api, 'campaign', opts),
  reloadGroups,
  reloadInfo: (api, row, groups, opts) => reloadOne(api, row, groups, 'campaign', opts),
  toolbar,
  columns: campaignColumns,
  filters,
  copyOptions: baseCopy('campaigns'),
  utilities: campaignUtilities,
  unavailable: [
    { title: 'Rascunhos do Gerenciador (importar, duplicar, publicar, excluir)', reason: 'api', note: 'Rascunhos não são expostos na API oficial. Alternativa: duplicar com status pausado e ativar quando estiver pronto.' },
    { title: 'Recuperar itens excluídos', reason: 'api', note: 'A exclusão pela API é definitiva; para manter o histórico, arquive.' },
    { title: 'Conjuntos de colunas prontos do Gerenciador', reason: 'api', note: 'As predefinições de colunas do Gerenciador não são expostas. Use o painel Colunas da grade.' },
  ],
}

const adsets = {
  id: 'adsets', tabGroup: 'camp', tabLabel: 'Conjuntos',
  title: 'Conjuntos de anúncios',
  subtitle: 'Orçamento, lance, agenda e métricas dos conjuntos de todas as suas contas',
  exportName: 'conjuntos',
  rowId: (r) => r.id,
  load: (api, opts) => loadLevel(api, 'adset', opts),
  reloadGroups,
  reloadInfo: (api, row, groups, opts) => reloadOne(api, row, groups, 'adset', opts),
  toolbar,
  columns: adsetColumns,
  filters,
  copyOptions: [...baseCopy('adsets'), { id: 'camp', title: 'ID | Nome da campanha', get: (r) => `${r.campaign_id} | ${r.campaign_name}` }],
  utilities: adsetUtilities,
  unavailable: [],
}

const adsitems = {
  id: 'adsitems', tabGroup: 'camp', tabLabel: 'Anúncios',
  title: 'Anúncios',
  subtitle: 'Anúncios de todas as suas contas, com conjunto, campanha e métricas do período',
  exportName: 'anuncios',
  rowId: (r) => r.id,
  load: (api, opts) => loadLevel(api, 'ad', opts),
  reloadGroups,
  reloadInfo: (api, row, groups, opts) => reloadOne(api, row, groups, 'ad', opts),
  toolbar,
  columns: adColumns,
  filters,
  copyOptions: [
    ...baseCopy('ads'),
    { id: 'set', title: 'ID | Nome do conjunto', get: (r) => `${r.adset_id} | ${r.adset_name}` },
    { id: 'camp', title: 'ID | Nome da campanha', get: (r) => `${r.campaign_id} | ${r.campaign_name}` },
  ],
  utilities: adUtilities,
  unavailable: [],
}

export default [camp, adsets, adsitems]
