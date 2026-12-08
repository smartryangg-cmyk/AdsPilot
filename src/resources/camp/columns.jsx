// Colunas das grades de campanhas, conjuntos e anúncios.
import { ACTION_LABEL, BID_STRATEGIES, DELIVERY, OBJECTIVES, STATUS } from './metrics.js'

const cur = (r) => r.account?.currency || 'BRL'
const m = (key) => (r) => (r.ins ? r.ins[key] : null)
const pct = (v) => (v === null || v === undefined ? <span className="g-empty">—</span> : `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`)
const dec = (v) => (v === null || v === undefined ? <span className="g-empty">—</span> : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const money = (v) => (v === undefined || v === null || v === '' || Number(v) === 0 ? null : v)

const statusCol = { id: 'status', title: 'Status', type: 'status', width: 110, value: (r) => STATUS[r.status]?.[0] || r.status, tone: (r) => STATUS[r.status]?.[1] || 'warn' }
const deliveryCol = { id: 'delivery', title: 'Entrega', type: 'status', width: 180, value: (r) => DELIVERY[r.effective_status]?.[0] || r.effective_status, tone: (r) => DELIVERY[r.effective_status]?.[1] || 'warn' }
const accountCols = [
  { id: 'account', title: 'Conta', type: 'text', width: 200, filter: 'select', value: (r) => r.account?.name },
  { id: 'account_id', title: 'ID da conta', type: 'id', width: 130, hidden: true, value: (r) => r.account?.account_id },
]
const objectiveCol = { id: 'objective', title: 'Objetivo', type: 'text', width: 130, filter: 'select', value: (r) => OBJECTIVES[r.objective] || r.objective }

const budgetCols = (hiddenRemaining = true) => [
  { id: 'daily_budget', title: 'Orçamento diário', group: 'Orçamento e agenda', type: 'money', width: 160, currency: cur, value: (r) => money(r.daily_budget) },
  { id: 'lifetime_budget', title: 'Orçamento total', group: 'Orçamento e agenda', type: 'money', width: 150, currency: cur, value: (r) => money(r.lifetime_budget) },
  { id: 'budget_remaining', title: 'Orçamento restante', group: 'Orçamento e agenda', type: 'money', width: 150, hidden: hiddenRemaining, currency: cur, value: (r) => money(r.budget_remaining) },
]
const bidCol = { id: 'bid_strategy', title: 'Estratégia de lance', group: 'Orçamento e agenda', type: 'text', width: 190, filter: 'select', value: (r) => BID_STRATEGIES[r.bid_strategy] || r.bid_strategy }

const metricCols = [
  { id: 'spend', title: 'Valor gasto', group: 'Desempenho', type: 'money', width: 130, currency: cur, value: m('spend') },
  { id: 'results', title: 'Resultados', group: 'Desempenho', type: 'number', width: 110, value: m('results') },
  { id: 'result_type', title: 'Tipo de resultado', group: 'Desempenho', type: 'text', width: 170, filter: 'select', value: (r) => (r.ins?.result_type ? ACTION_LABEL[r.ins.result_type] || r.ins.result_type : null) },
  { id: 'cpr', title: 'Custo por resultado', group: 'Desempenho', type: 'money', width: 150, currency: cur, value: m('cpr') },
  { id: 'reach', title: 'Alcance', group: 'Desempenho', type: 'number', width: 110, value: m('reach') },
  { id: 'impressions', title: 'Impressões', group: 'Desempenho', type: 'number', width: 120, value: m('impressions') },
  { id: 'frequency', title: 'Frequência', group: 'Desempenho', type: 'number', width: 110, value: m('frequency'), render: (r) => dec(r.ins?.frequency) },
  { id: 'cpm', title: 'CPM', group: 'Desempenho', type: 'money', width: 110, currency: cur, value: m('cpm') },
  { id: 'clicks', title: 'Cliques (todos)', group: 'Cliques', type: 'number', width: 120, value: m('clicks') },
  { id: 'link_clicks', title: 'Cliques no link', group: 'Cliques', type: 'number', width: 120, hidden: true, value: m('link_clicks') },
  { id: 'ctr', title: 'CTR', group: 'Cliques', type: 'number', width: 90, value: m('ctr'), render: (r) => pct(r.ins?.ctr) },
  { id: 'cpc', title: 'CPC', group: 'Cliques', type: 'money', width: 100, currency: cur, value: m('cpc') },
  { id: 'value', title: 'Valor de conversão', group: 'Conversões e vendas', type: 'money', width: 150, hidden: true, currency: cur, value: (r) => (r.ins?.value ? r.ins.value : null) },
  { id: 'roas', title: 'ROAS', group: 'Conversões e vendas', type: 'number', width: 90, hidden: true, value: m('roas'), render: (r) => dec(r.ins?.roas) },
  { id: 'engagement', title: 'Engajamento', group: 'Engajamento', type: 'number', width: 120, hidden: true, value: m('engagement') },
  { id: 'conversations', title: 'Conversas iniciadas', group: 'Mensagens', type: 'number', width: 150, hidden: true, value: m('conversations') },
  { id: 'video_views', title: 'Visualizações de vídeo', group: 'Vídeo', type: 'number', width: 160, hidden: true, value: m('video_views') },
]

export const campaignColumns = [
  statusCol,
  { id: 'name', title: 'Campanha', type: 'text', width: 260, pinned: true, value: (r) => r.name },
  deliveryCol,
  ...budgetCols(),
  ...metricCols,
  ...accountCols,
  objectiveCol,
  bidCol,
  { id: 'start_time', title: 'Início', group: 'Orçamento e agenda', type: 'date', width: 110, value: (r) => r.start_time },
  { id: 'stop_time', title: 'Término', group: 'Orçamento e agenda', type: 'date', width: 110, value: (r) => r.stop_time },
  { id: 'created_time', title: 'Criada em', type: 'date', width: 110, hidden: true, value: (r) => r.created_time },
  { id: 'id', title: 'ID da campanha', type: 'id', width: 150, value: (r) => r.id },
]

export const adsetColumns = [
  statusCol,
  { id: 'name', title: 'Conjunto', type: 'text', width: 250, pinned: true, value: (r) => r.name },
  deliveryCol,
  { id: 'campaign', title: 'Campanha', type: 'text', width: 200, value: (r) => r.campaign_name },
  ...budgetCols(),
  ...metricCols,
  ...accountCols,
  objectiveCol,
  { id: 'optimization_goal', title: 'Meta de otimização', type: 'text', width: 170, hidden: true, filter: 'select', value: (r) => r.optimization_goal },
  { id: 'campaign_budget', title: 'Orçamento na campanha', group: 'Orçamento e agenda', type: 'bool', width: 120, hidden: true, value: (r) => !!r.campaign_budget },
  bidCol,
  { id: 'bid_amount', title: 'Limite de lance', group: 'Orçamento e agenda', type: 'money', width: 130, currency: cur, value: (r) => money(r.bid_amount) },
  { id: 'start_time', title: 'Início', group: 'Orçamento e agenda', type: 'date', width: 110, value: (r) => r.start_time },
  { id: 'end_time', title: 'Término', group: 'Orçamento e agenda', type: 'date', width: 110, value: (r) => r.end_time },
  { id: 'created_time', title: 'Criado em', type: 'date', width: 110, hidden: true, value: (r) => r.created_time },
  { id: 'id', title: 'ID do conjunto', type: 'id', width: 150, value: (r) => r.id },
  { id: 'campaign_id', title: 'ID da campanha', type: 'id', width: 150, hidden: true, value: (r) => r.campaign_id },
]

export const adColumns = [
  statusCol,
  { id: 'name', title: 'Anúncio', type: 'text', width: 240, pinned: true, value: (r) => r.name },
  deliveryCol,
  { id: 'adset', title: 'Conjunto', type: 'text', width: 210, value: (r) => r.adset_name },
  ...metricCols,
  { id: 'campaign', title: 'Campanha', type: 'text', width: 210, value: (r) => r.campaign_name },
  ...accountCols,
  objectiveCol,
  { id: 'created_time', title: 'Criado em', type: 'date', width: 110, hidden: true, value: (r) => r.created_time },
  { id: 'id', title: 'ID do anúncio', type: 'id', width: 150, value: (r) => r.id },
  { id: 'adset_id', title: 'ID do conjunto', type: 'id', width: 150, hidden: true, value: (r) => r.adset_id },
  { id: 'campaign_id', title: 'ID da campanha', type: 'id', width: 150, hidden: true, value: (r) => r.campaign_id },
  { id: 'creative_id', title: 'ID do criativo', type: 'id', width: 150, hidden: true, value: (r) => r.creative?.id },
]
