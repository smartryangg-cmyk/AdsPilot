// Recurso: contas de anúncio.
import { mapLimit, soft, notes, roleOfTasks, myBusinessUsers } from '../shared.js'
import { columns, STATUS, REASON } from './columns.jsx'
import utilities from './utilities.js'

const FIELDS = 'id,account_id,name,account_status,disable_reason,currency,timezone_name,timezone_offset_hours_utc,amount_spent,balance,spend_cap,min_daily_budget,created_time,business_country_code,owner,is_personal,is_prepay_account,user_tasks,business{id,name},funding_source_details'

async function people(api, acc) {
  if (!acc.business?.id) return { people: [], partners: [] }
  const [assigned, partners] = await Promise.all([
    soft(api.list(`${acc.id}/assigned_users`, { business: acc.business.id, fields: 'id,name,tasks' }), null),
    soft(api.list(`${acc.id}/agencies`, { fields: 'id,name,permitted_tasks' }), null),
  ])
  return { people: assigned, partners }
}

export default {
  id: 'ads',
  title: 'Contas de anúncio',
  subtitle: 'Status, saldo, limites, pessoas e parceiros de todas as contas que seu token alcança',
  nav: { group: 'Anúncios', label: 'Contas de anúncio', icon: '▤', order: 10 },
  exportName: 'contas-de-anuncio',
  rowId: (row) => row.id,

  async load(api, { signal } = {}) {
    const [accounts, mine] = await Promise.all([api.list('me/adaccounts', { fields: FIELDS }, { signal }), myBusinessUsers(api)])
    const saved = notes.all('ads')
    await mapLimit(accounts, 4, async (acc) => {
      Object.assign(acc, await people(api, acc))
      acc.note = saved[acc.id] || ''
      acc.my_user = mine[acc.business?.id] || null
    })
    return accounts
  },

  reloadGroups: [
    { id: 'financeiro', title: 'Status, saldo e limites' },
    { id: 'pessoas', title: 'Pessoas e parceiros' },
  ],
  async reloadInfo(api, row, groups, { signal } = {}) {
    const patch = {}
    if (!groups.length || groups.includes('financeiro')) Object.assign(patch, await api.get(row.id, { fields: FIELDS }, { signal }))
    if (!groups.length || groups.includes('pessoas')) Object.assign(patch, await people(api, { ...row, ...patch }))
    delete patch.type
    return patch
  },

  columns,
  filters: [
    { id: 'situacao', title: 'Situação', options: [{ value: 'ok', label: 'Ativas' }, { value: 'problema', label: 'Com problema' }], test: (r, v) => (v === 'ok') === (r.account_status === 1) },
    { id: 'tipo', title: 'Pagamento', options: [{ value: 'pre', label: 'Pré-pago' }, { value: 'pos', label: 'Pós-pago' }], test: (r, v) => (v === 'pre') === !!r.is_prepay_account },
    { id: 'limite', title: 'Limite de gasto', options: [{ value: 'com', label: 'Com limite' }, { value: 'sem', label: 'Sem limite' }, { value: 'perto', label: 'Acima de 80% do limite' }],
      test: (r, v) => { const cap = Number(r.spend_cap || 0); return v === 'sem' ? !cap : v === 'com' ? !!cap : !!cap && Number(r.amount_spent || 0) / cap >= 0.8 } },
  ],
  copyOptions: [
    { id: 'num', title: 'ID sem act_', get: (r) => r.account_id },
    { id: 'idnome', title: 'ID | Nome', get: (r) => `${r.account_id} | ${r.name}` },
    { id: 'pessoas', title: 'pessoas com acesso', get: (r) => (r.people || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'parceiros', title: 'BMs parceiros', get: (r) => (r.partners || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'bm', title: 'BM dono', get: (r) => (r.business ? `${r.business.id} | ${r.business.name}` : null) },
  ],
  utilities,
  unavailable: [
    { title: 'Adicionar, trocar ou remover cartões', reason: 'escopo', note: 'Dados de cartão não passam pelo AdsPilot. Meios de pagamento se gerenciam na tela de cobrança da Meta.' },
    { title: 'Limite oculto e administradores ocultos', reason: 'api', note: 'A API oficial não expõe esses dados.' },
    { title: 'Limite de faturamento e data da próxima cobrança', reason: 'api', note: 'Não constam na referência atual da Marketing API.' },
    { title: 'Fechar ou reabrir conta', reason: 'api', note: 'Só pela interface da Meta.' },
    { title: 'Ativar pré-pago', reason: 'api', note: 'A conversão de modo de pagamento não tem endpoint oficial.' },
    { title: 'Separar conta do BM', reason: 'api', note: 'O fluxo completo (sair do BM e fechar) não existe na API oficial.' },
    { title: 'Baixar faturas', reason: 'api', note: 'Faturas ficam na tela de cobrança; a API só cobre contas com fatura mensal.' },
    { title: 'Alterar país, moeda, fuso e dados fiscais', reason: 'api', note: 'Moeda e fuso não mudam depois da criação; dados fiscais se editam na Meta.' },
    { title: 'Verificações de restrição, selfie, localização e telefone', reason: 'api', note: 'Verificações de segurança e contestações são feitas pelo próprio usuário na Meta. Automatizar isso está fora do que fazemos.' },
    { title: 'Excluir rascunhos', reason: 'api', note: 'Rascunhos do Gerenciador não são expostos na API.' },
  ],
}
export { STATUS, REASON, roleOfTasks }
