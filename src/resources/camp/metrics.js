// Período, rótulos e leitura de Insights para campanhas, conjuntos e anúncios.

export const PERIODS = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: 'last_7d', label: 'Últimos 7 dias' },
  { value: 'last_14d', label: 'Últimos 14 dias' },
  { value: 'last_30d', label: 'Últimos 30 dias' },
  { value: 'this_month', label: 'Este mês' },
  { value: 'last_month', label: 'Mês passado' },
  { value: 'maximum', label: 'Máximo' },
]
export const periodLabel = (v) => PERIODS.find((p) => p.value === v)?.label || v

const PERIOD_KEY = 'adspilot.camp.period'
const DEFAULT_PERIOD = 'last_7d'
// o mesmo período vale para as três abas (comparação só faz sentido com período igual)
let memory = null // quando não há localStorage (testes) ou ele falha
export const period = {
  options: PERIODS,
  get() {
    let v = memory
    try { v = localStorage.getItem(PERIOD_KEY) ?? memory } catch { /* sem armazenamento */ }
    return PERIODS.some((p) => p.value === v) ? v : DEFAULT_PERIOD
  },
  set(v) { memory = v; try { localStorage.setItem(PERIOD_KEY, v) } catch { /* sem armazenamento */ } },
}

// janela de atribuição fixa, para que linhas e períodos sejam comparáveis
export const ATTRIBUTION = ['7d_click', '1d_view']
export const INSIGHT_FIELDS = 'campaign_id,adset_id,ad_id,spend,impressions,reach,frequency,clicks,inline_link_clicks,ctr,cpc,cpm,actions,action_values,cost_per_action_type,purchase_roas'

export const OBJECTIVES = {
  OUTCOME_SALES: 'Vendas', OUTCOME_LEADS: 'Cadastros', OUTCOME_TRAFFIC: 'Tráfego', OUTCOME_ENGAGEMENT: 'Engajamento',
  OUTCOME_AWARENESS: 'Reconhecimento', OUTCOME_APP_PROMOTION: 'Promoção de app',
  // objetivos antigos que ainda aparecem em campanhas velhas
  CONVERSIONS: 'Conversões', LINK_CLICKS: 'Cliques no link', MESSAGES: 'Mensagens', LEAD_GENERATION: 'Geração de cadastros', REACH: 'Alcance', POST_ENGAGEMENT: 'Engajamento com a publicação', VIDEO_VIEWS: 'Visualizações de vídeo',
}

export const STATUS = {
  ACTIVE: ['Ativo', 'ok'], PAUSED: ['Pausado', 'mute'], ARCHIVED: ['Arquivado', 'mute'], DELETED: ['Excluído', 'bad'],
}
export const DELIVERY = {
  ACTIVE: ['Ativo', 'ok'], PAUSED: ['Pausado', 'mute'], ARCHIVED: ['Arquivado', 'mute'], DELETED: ['Excluído', 'bad'],
  CAMPAIGN_PAUSED: ['Campanha pausada', 'mute'], ADSET_PAUSED: ['Conjunto pausado', 'mute'],
  IN_PROCESS: ['Processando', 'warn'], PENDING_REVIEW: ['Em análise', 'warn'], PREAPPROVED: ['Pré-aprovado', 'warn'],
  DISAPPROVED: ['Reprovado', 'bad'], WITH_ISSUES: ['Com problemas', 'bad'], PENDING_BILLING_INFO: ['Falta pagamento', 'warn'],
  ACCOUNT_PAYMENT_ISSUE: ['Pagamento pendente', 'bad'],
}
export const BID_STRATEGIES = {
  LOWEST_COST_WITHOUT_CAP: 'Maior volume (sem limite)',
  COST_CAP: 'Meta de custo por resultado',
  LOWEST_COST_WITH_BID_CAP: 'Limite de lance',
  LOWEST_COST_WITH_MIN_ROAS: 'ROAS mínimo',
}
export const BID_OPTIONS = Object.entries(BID_STRATEGIES).map(([value, label]) => ({ value, label }))

// tipo de ação que conta como "resultado" para cada objetivo, em ordem de preferência
const RESULT_TYPES = {
  sales: ['offsite_conversion.fb_pixel_purchase', 'purchase', 'omni_purchase', 'onsite_web_purchase'],
  leads: ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead'],
  messages: ['onsite_conversion.messaging_conversation_started_7d'],
  traffic: ['landing_page_view', 'link_click'],
  engagement: ['onsite_conversion.messaging_conversation_started_7d', 'post_engagement'],
  app: ['mobile_app_install', 'app_install', 'omni_app_install'],
}
const OBJ_RESULT = {
  OUTCOME_SALES: 'sales', CONVERSIONS: 'sales', OUTCOME_LEADS: 'leads', LEAD_GENERATION: 'leads', MESSAGES: 'messages',
  OUTCOME_TRAFFIC: 'traffic', LINK_CLICKS: 'traffic', OUTCOME_ENGAGEMENT: 'engagement', POST_ENGAGEMENT: 'engagement', OUTCOME_APP_PROMOTION: 'app',
}
export const ACTION_LABEL = {
  'offsite_conversion.fb_pixel_purchase': 'Compras', purchase: 'Compras', omni_purchase: 'Compras', onsite_web_purchase: 'Compras',
  lead: 'Cadastros', 'onsite_conversion.lead_grouped': 'Cadastros', 'offsite_conversion.fb_pixel_lead': 'Cadastros',
  'onsite_conversion.messaging_conversation_started_7d': 'Conversas iniciadas', landing_page_view: 'Visualizações da página de destino',
  link_click: 'Cliques no link', post_engagement: 'Engajamento com a publicação', mobile_app_install: 'Instalações do app', app_install: 'Instalações do app', omni_app_install: 'Instalações do app',
  reach: 'Alcance',
}

const n = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v))
const cents = (v) => Math.round(n(v) * 100) // Insights devolve valores em unidade da moeda ("742.30")
const act = (list, type) => n((list || []).find((a) => a.action_type === type)?.value)
const firstAct = (list, types) => { for (const t of types) { const v = (list || []).find((a) => a.action_type === t); if (v) return t } return null }

/**
 * Converte uma linha de Insights da API em métricas prontas para a grade.
 * Dinheiro sai em centavos (como o resto da Marketing API). Sem linha de Insights = null (vazio ≠ zero).
 */
export function parseInsights(raw, objective) {
  if (!raw) return null
  const kind = OBJ_RESULT[objective]
  let type = kind ? firstAct(raw.actions, RESULT_TYPES[kind]) : null
  if (!type && !kind && objective !== 'OUTCOME_AWARENESS' && objective !== 'REACH') type = firstAct(raw.actions, [...RESULT_TYPES.sales, ...RESULT_TYPES.leads, ...RESULT_TYPES.messages])
  const awareness = objective === 'OUTCOME_AWARENESS' || objective === 'REACH'
  const results = awareness ? n(raw.reach) : type ? act(raw.actions, type) : 0
  const spend = cents(raw.spend)
  const purchaseType = firstAct(raw.action_values, RESULT_TYPES.sales)
  const value = purchaseType ? cents(act(raw.action_values, purchaseType)) : 0
  const roasRaw = (raw.purchase_roas || [])[0]?.value
  return {
    spend,
    impressions: n(raw.impressions),
    reach: n(raw.reach),
    frequency: raw.frequency !== undefined ? Math.round(n(raw.frequency) * 100) / 100 : (n(raw.reach) ? Math.round((n(raw.impressions) / n(raw.reach)) * 100) / 100 : 0),
    clicks: n(raw.clicks),
    link_clicks: n(raw.inline_link_clicks),
    ctr: Math.round(n(raw.ctr) * 100) / 100,
    cpc: raw.cpc !== undefined ? cents(raw.cpc) : null,
    cpm: raw.cpm !== undefined ? cents(raw.cpm) : null,
    results,
    result_type: awareness ? 'reach' : type || (kind ? RESULT_TYPES[kind][0] : null),
    cpr: results ? Math.round(spend / results) : null,
    value,
    roas: roasRaw !== undefined ? Math.round(n(roasRaw) * 100) / 100 : (value && spend ? Math.round((value / spend) * 100) / 100 : null),
    engagement: act(raw.actions, 'post_engagement'),
    conversations: act(raw.actions, 'onsite_conversion.messaging_conversation_started_7d'),
    video_views: act(raw.actions, 'video_view'),
  }
}

/** Busca as métricas de UM objeto (campanha, conjunto ou anúncio) num período. */
export async function fetchInsights(api, id, preset, objective, { signal } = {}) {
  const res = await api.get(`${id}/insights`, { date_preset: preset, fields: INSIGHT_FIELDS, action_attribution_windows: ATTRIBUTION }, { signal })
  return parseInsights(res.data?.[0], objective)
}
