// Dados fictícios para o modo demonstração. Nenhum dado real.
const ins = (spend, impressions, clicks, results, type = 'purchase') => ({
  data: [{
    spend: String(spend), impressions: String(impressions), clicks: String(clicks),
    ctr: String(((clicks / impressions) * 100).toFixed(2)), cpc: String((spend / clicks).toFixed(2)),
    cpm: String(((spend / impressions) * 1000).toFixed(2)),
    actions: results ? [{ action_type: type, value: String(results) }] : [],
  }],
})

export const adAccounts = [
  { id: 'act_1001', account_id: '1001', name: 'Loja Aurora — Principal', account_status: 1, disable_reason: 0, currency: 'BRL', timezone_name: 'America/Sao_Paulo', amount_spent: '1843250', balance: '32900', spend_cap: '5000000', business: { id: 'bm_1', name: 'Aurora Comércio' }, funding_source_details: { display_string: 'Visa •••• 4821' } },
  { id: 'act_1002', account_id: '1002', name: 'Loja Aurora — Remarketing', account_status: 1, disable_reason: 0, currency: 'BRL', timezone_name: 'America/Sao_Paulo', amount_spent: '412000', balance: '0', spend_cap: '', business: { id: 'bm_1', name: 'Aurora Comércio' }, funding_source_details: { display_string: 'Pix pré-pago' } },
  { id: 'act_1003', account_id: '1003', name: 'Clínica Vita — Leads', account_status: 3, disable_reason: 3, currency: 'BRL', timezone_name: 'America/Sao_Paulo', amount_spent: '96510', balance: '12840', spend_cap: '', business: { id: 'bm_2', name: 'Vita Saúde' }, funding_source_details: { display_string: 'Mastercard •••• 1190' } },
  { id: 'act_1004', account_id: '1004', name: 'Curso Prisma — Lançamento', account_status: 2, disable_reason: 1, currency: 'BRL', timezone_name: 'America/Sao_Paulo', amount_spent: '2210400', balance: '0', spend_cap: '', business: { id: 'bm_3', name: 'Prisma Educação' }, funding_source_details: { display_string: 'Boleto' } },
  { id: 'act_1005', account_id: '1005', name: 'Prisma — Perpétuo', account_status: 1, disable_reason: 0, currency: 'USD', timezone_name: 'America/New_York', amount_spent: '784300', balance: '2100', spend_cap: '1500000', business: { id: 'bm_3', name: 'Prisma Educação' }, funding_source_details: { display_string: 'Amex •••• 3007' } },
]

export const campaigns = [
  { id: 'c_1', account_id: 'act_1001', name: '[VENDAS] Coleção Verão — ABO', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_SALES', daily_budget: '15000', insights: ins(742.3, 98210, 2140, 38) },
  { id: 'c_2', account_id: 'act_1001', name: '[VENDAS] Advantage+ Catálogo', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_SALES', daily_budget: '30000', insights: ins(1980.5, 210400, 4890, 71) },
  { id: 'c_3', account_id: 'act_1001', name: '[TRÁFEGO] Blog — Topo de funil', status: 'PAUSED', effective_status: 'PAUSED', objective: 'OUTCOME_TRAFFIC', daily_budget: '5000', insights: ins(120.8, 40210, 1510, 0) },
  { id: 'c_4', account_id: 'act_1002', name: '[RMK] Carrinho abandonado 7d', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_SALES', daily_budget: '8000', insights: ins(390.1, 22100, 830, 27) },
  { id: 'c_5', account_id: 'act_1003', name: '[LEADS] Avaliação gratuita', status: 'ACTIVE', effective_status: 'ACCOUNT_PAYMENT_ISSUE', objective: 'OUTCOME_LEADS', daily_budget: '6000', insights: ins(211.4, 18300, 402, 33, 'lead') },
  { id: 'c_6', account_id: 'act_1005', name: '[VENDAS] Perpétuo — Vídeo depoimento', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_SALES', daily_budget: '20000', insights: ins(1105.0, 120900, 2310, 19) },
  { id: 'c_7', account_id: 'act_1005', name: '[MSG] WhatsApp — Dúvidas', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_ENGAGEMENT', daily_budget: '4000', insights: ins(260.2, 30500, 690, 88, 'onsite_conversion.messaging_conversation_started_7d') },
]

export const adsets = [
  { id: 'as_1', campaign_id: 'c_1', name: 'Mulheres 25-44 — Interesses moda', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '7500', optimization_goal: 'OFFSITE_CONVERSIONS', insights: ins(401.2, 51000, 1200, 22) },
  { id: 'as_2', campaign_id: 'c_1', name: 'Lookalike 1% compradores', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '7500', optimization_goal: 'OFFSITE_CONVERSIONS', insights: ins(341.1, 47210, 940, 16) },
  { id: 'as_3', campaign_id: 'c_2', name: 'Advantage+ — Brasil', status: 'ACTIVE', effective_status: 'ACTIVE', optimization_goal: 'OFFSITE_CONVERSIONS', insights: ins(1980.5, 210400, 4890, 71) },
  { id: 'as_4', campaign_id: 'c_4', name: 'Visitantes carrinho 7d', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '8000', optimization_goal: 'OFFSITE_CONVERSIONS', insights: ins(390.1, 22100, 830, 27) },
  { id: 'as_5', campaign_id: 'c_6', name: 'Aberto — Brasil 18-55', status: 'ACTIVE', effective_status: 'ACTIVE', daily_budget: '20000', optimization_goal: 'OFFSITE_CONVERSIONS', insights: ins(1105.0, 120900, 2310, 19) },
]

export const ads = [
  { id: 'ad_1', adset_id: 'as_1', name: 'Carrossel 5 looks', status: 'ACTIVE', effective_status: 'ACTIVE', insights: ins(220.4, 28000, 700, 13) },
  { id: 'ad_2', adset_id: 'as_1', name: 'Vídeo UGC 15s', status: 'ACTIVE', effective_status: 'ACTIVE', insights: ins(180.8, 23000, 500, 9) },
  { id: 'ad_3', adset_id: 'as_2', name: 'Imagem estática — 20% OFF', status: 'PAUSED', effective_status: 'PAUSED', insights: ins(341.1, 47210, 940, 16) },
  { id: 'ad_4', adset_id: 'as_4', name: 'Dinâmico catálogo', status: 'ACTIVE', effective_status: 'ACTIVE', insights: ins(390.1, 22100, 830, 27) },
  { id: 'ad_5', adset_id: 'as_5', name: 'Depoimento Ana — 45s', status: 'ACTIVE', effective_status: 'WITH_ISSUES', insights: ins(1105.0, 120900, 2310, 19) },
]

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()

export const pixels = [
  { id: 'px_1', account_id: 'act_1001', name: 'Pixel Loja Aurora', last_fired_time: ago(0.2), is_unavailable: false, creation_time: '2024-03-02T10:00:00+0000', owner_business: { name: 'Aurora Comércio' } },
  { id: 'px_2', account_id: 'act_1002', name: 'Pixel Loja Aurora', last_fired_time: ago(0.2), is_unavailable: false, creation_time: '2024-03-02T10:00:00+0000', owner_business: { name: 'Aurora Comércio' } },
  { id: 'px_3', account_id: 'act_1003', name: 'Pixel Clínica Vita', last_fired_time: ago(52), is_unavailable: false, creation_time: '2025-01-15T10:00:00+0000', owner_business: { name: 'Vita Saúde' } },
  { id: 'px_4', account_id: 'act_1005', name: 'Pixel Prisma', last_fired_time: ago(1.5), is_unavailable: false, creation_time: '2023-08-20T10:00:00+0000', owner_business: { name: 'Prisma Educação' } },
]

export const pixelStats = {
  px_1: [{ value: 'PageView', count: 48210 }, { value: 'ViewContent', count: 20114 }, { value: 'AddToCart', count: 3120 }, { value: 'InitiateCheckout', count: 1402 }, { value: 'Purchase', count: 412 }],
  px_2: [{ value: 'PageView', count: 48210 }, { value: 'Purchase', count: 412 }],
  px_3: [{ value: 'PageView', count: 2210 }, { value: 'Lead', count: 0 }],
  px_4: [{ value: 'PageView', count: 18320 }, { value: 'InitiateCheckout', count: 610 }, { value: 'Purchase', count: 97 }],
}

export const businesses = [
  { id: 'bm_1', name: 'Aurora Comércio', verification_status: 'verified', created_time: '2022-05-10T12:00:00+0000', owned_ad_accounts: { summary: { total_count: 2 } }, owned_pages: { summary: { total_count: 1 } } },
  { id: 'bm_2', name: 'Vita Saúde', verification_status: 'pending_submission', created_time: '2024-11-02T12:00:00+0000', owned_ad_accounts: { summary: { total_count: 1 } }, owned_pages: { summary: { total_count: 1 } } },
  { id: 'bm_3', name: 'Prisma Educação', verification_status: 'not_verified', created_time: '2023-02-21T12:00:00+0000', owned_ad_accounts: { summary: { total_count: 2 } }, owned_pages: { summary: { total_count: 2 } } },
]

export const businessUsers = {
  bm_1: [{ id: 'u1', name: 'Marina Souza', email: 'marina@aurora.example', role: 'ADMIN' }, { id: 'u2', name: 'Pedro Lima', email: 'pedro@agencia.example', role: 'EMPLOYEE' }],
  bm_2: [{ id: 'u3', name: 'Dra. Helena', email: 'helena@vita.example', role: 'ADMIN' }],
  bm_3: [{ id: 'u4', name: 'Carlos Prisma', email: 'carlos@prisma.example', role: 'ADMIN' }, { id: 'u2', name: 'Pedro Lima', email: 'pedro@agencia.example', role: 'EMPLOYEE' }],
}

export const pages = [
  { id: 'pg_1', name: 'Loja Aurora', category: 'Loja de roupas', fan_count: 48210, followers_count: 51022, access_token: 'demo', link: '#' },
  { id: 'pg_2', name: 'Clínica Vita', category: 'Centro médico', fan_count: 3120, followers_count: 3390, access_token: 'demo', link: '#' },
  { id: 'pg_3', name: 'Prisma Educação', category: 'Educação', fan_count: 22900, followers_count: 24810, access_token: 'demo', link: '#' },
]

export const posts = [
  { id: 'pg_1_p1', page_id: 'pg_1', message: 'Coleção Verão chegou! Frete grátis acima de R$199 ☀️', created_time: ago(20), comments: { summary: { total_count: 4 } }, reactions: { summary: { total_count: 312 } } },
  { id: 'pg_1_p2', page_id: 'pg_1', message: 'Qual look você usaria no fim de semana? 1, 2 ou 3?', created_time: ago(70), comments: { summary: { total_count: 2 } }, reactions: { summary: { total_count: 128 } } },
  { id: 'pg_2_p1', page_id: 'pg_2', message: 'Agende sua avaliação gratuita esta semana.', created_time: ago(30), comments: { summary: { total_count: 2 } }, reactions: { summary: { total_count: 41 } } },
  { id: 'pg_3_p1', page_id: 'pg_3', message: 'Aula ao vivo hoje às 20h: como montar seu primeiro funil.', created_time: ago(5), comments: { summary: { total_count: 3 } }, reactions: { summary: { total_count: 209 } } },
]

export const comments = [
  { id: 'cm_1', post_id: 'pg_1_p1', message: 'Qual o preço do vestido azul?', from: { name: 'Juliana' }, created_time: ago(19) },
  { id: 'cm_2', post_id: 'pg_1_p1', message: 'Tem tamanho G?', from: { name: 'Renata' }, created_time: ago(18) },
  { id: 'cm_3', post_id: 'pg_1_p1', message: 'Quanto fica o frete pra Recife?', from: { name: 'Marcos' }, created_time: ago(15) },
  { id: 'cm_4', post_id: 'pg_1_p1', message: 'Lindos demais 😍', from: { name: 'Bia' }, created_time: ago(10) },
  { id: 'cm_5', post_id: 'pg_1_p2', message: 'O 2 com certeza', from: { name: 'Carla' }, created_time: ago(60) },
  { id: 'cm_6', post_id: 'pg_1_p2', message: 'preço do look 3?', from: { name: 'Tati' }, created_time: ago(50) },
  { id: 'cm_7', post_id: 'pg_2_p1', message: 'Como agendar?', from: { name: 'Rogério' }, created_time: ago(25) },
  { id: 'cm_8', post_id: 'pg_2_p1', message: 'Atende convênio?', from: { name: 'Lúcia' }, created_time: ago(22) },
  { id: 'cm_9', post_id: 'pg_3_p1', message: 'Vai ter gravação?', from: { name: 'André' }, created_time: ago(4) },
  { id: 'cm_10', post_id: 'pg_3_p1', message: 'Qual o link da aula?', from: { name: 'Paula' }, created_time: ago(3) },
  { id: 'cm_11', post_id: 'pg_3_p1', message: 'Top!', from: { name: 'Leo' }, created_time: ago(2) },
]

export const conversations = [
  { id: 'cv_1', page_id: 'pg_1', updated_time: ago(0.5), snippet: 'Oi, meu pedido #4412 já saiu?', unread_count: 1, participants: { data: [{ id: 'psid_1', name: 'Juliana Alves' }, { id: 'pg_1', name: 'Loja Aurora' }] } },
  { id: 'cv_2', page_id: 'pg_1', updated_time: ago(3), snippet: 'Obrigada!', unread_count: 0, participants: { data: [{ id: 'psid_2', name: 'Renata Dias' }, { id: 'pg_1', name: 'Loja Aurora' }] } },
  { id: 'cv_3', page_id: 'pg_2', updated_time: ago(1), snippet: 'Tem horário sábado?', unread_count: 2, participants: { data: [{ id: 'psid_3', name: 'Rogério Nunes' }, { id: 'pg_2', name: 'Clínica Vita' }] } },
  { id: 'cv_4', page_id: 'pg_3', updated_time: ago(6), snippet: 'Consigo parcelar em 12x?', unread_count: 1, participants: { data: [{ id: 'psid_4', name: 'Paula Reis' }, { id: 'pg_3', name: 'Prisma Educação' }] } },
]

export const messages = {
  cv_1: [{ id: 'm1', message: 'Oi, meu pedido #4412 já saiu?', from: { id: 'psid_1', name: 'Juliana Alves' }, created_time: ago(0.5) }],
  cv_2: [{ id: 'm2', message: 'Vocês trocam tamanho?', from: { id: 'psid_2', name: 'Renata Dias' }, created_time: ago(4) }, { id: 'm3', message: 'Trocamos sim, em até 30 dias!', from: { id: 'pg_1', name: 'Loja Aurora' }, created_time: ago(3.5) }, { id: 'm4', message: 'Obrigada!', from: { id: 'psid_2', name: 'Renata Dias' }, created_time: ago(3) }],
  cv_3: [{ id: 'm5', message: 'Boa tarde', from: { id: 'psid_3', name: 'Rogério Nunes' }, created_time: ago(1.1) }, { id: 'm6', message: 'Tem horário sábado?', from: { id: 'psid_3', name: 'Rogério Nunes' }, created_time: ago(1) }],
  cv_4: [{ id: 'm7', message: 'Consigo parcelar em 12x?', from: { id: 'psid_4', name: 'Paula Reis' }, created_time: ago(6) }],
}
