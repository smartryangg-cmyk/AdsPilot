import { roleOfTasks } from '../shared.js'

export const STATUS = {
  1: ['Ativa', 'ok'], 2: ['Desativada', 'bad'], 3: ['Pagamento pendente', 'warn'], 7: ['Em revisão de risco', 'warn'],
  8: ['Acerto pendente', 'warn'], 9: ['Período de carência', 'warn'], 100: ['Fechamento pendente', 'bad'], 101: ['Fechada', 'bad'], 201: ['Qualquer ativa', 'ok'], 202: ['Qualquer fechada', 'bad'],
}
export const REASON = {
  0: '', 1: 'Integridade de anúncios', 2: 'Revisão de propriedade intelectual', 3: 'Risco de pagamento', 4: 'Conta cinza encerrada', 5: 'Revisão de AFC',
  6: 'Integridade do Business', 7: 'Fechamento permanente', 8: 'Conta de revendedor não usada', 9: 'Conta não usada', 10: 'Política de Business', 11: 'Conta comprometida',
}
const cur = (r) => r.currency
const cap = (r) => Number(r.spend_cap || 0)

export const columns = [
  { id: 'status', title: 'Status', type: 'status', width: 170, value: (r) => STATUS[r.account_status]?.[0] || `Status ${r.account_status}`, tone: (r) => STATUS[r.account_status]?.[1] || 'warn' },
  { id: 'name', title: 'Conta', type: 'text', width: 230, pinned: true, value: (r) => r.name },
  { id: 'account_id', title: 'ID da conta', type: 'id', width: 150, value: (r) => r.account_id },
  { id: 'note', title: 'Nota', type: 'text', width: 160, value: (r) => r.note },
  { id: 'balance', title: 'Saldo devedor', group: 'Financeiro', type: 'money', width: 130, value: (r) => r.balance, currency: cur },
  { id: 'spend_cap', title: 'Limite de gasto', group: 'Financeiro', type: 'money', width: 140, value: (r) => (cap(r) ? r.spend_cap : null), currency: cur },
  { id: 'cap_left', title: 'Limite restante', group: 'Financeiro', type: 'money', width: 140, value: (r) => (cap(r) ? Math.max(0, cap(r) - Number(r.amount_spent || 0)) : null), currency: cur },
  { id: 'amount_spent', title: 'Total gasto', group: 'Financeiro', type: 'money', width: 130, value: (r) => r.amount_spent, currency: cur },
  { id: 'min_daily_budget', title: 'Orçamento diário mínimo', group: 'Financeiro', type: 'money', width: 170, hidden: true, value: (r) => r.min_daily_budget, currency: cur },
  { id: 'currency', title: 'Moeda', group: 'Financeiro', type: 'text', width: 90, filter: 'select', value: (r) => r.currency },
  { id: 'payment', title: 'Pagamento', group: 'Financeiro', type: 'text', width: 170, value: (r) => r.funding_source_details?.display_string },
  { id: 'prepay', title: 'Pré-pago', group: 'Financeiro', type: 'bool', width: 100, hidden: true, value: (r) => !!r.is_prepay_account },
  { id: 'people', title: 'Pessoas', group: 'Acesso', type: 'list', width: 200, value: (r) => r.people || [] },
  { id: 'admins', title: 'Qtde. de admins', group: 'Acesso', type: 'number', width: 130, hidden: true, value: (r) => (r.people ? r.people.filter((p) => p.tasks?.includes('MANAGE')).length : null) },
  { id: 'role', title: 'Meu papel', group: 'Acesso', type: 'text', width: 130, filter: 'select', value: (r) => roleOfTasks(r.user_tasks) },
  { id: 'bm', title: 'BM dono', group: 'Acesso', type: 'text', width: 170, filter: 'select', value: (r) => r.business?.name },
  { id: 'bm_id', title: 'ID do BM', group: 'Acesso', type: 'id', width: 150, hidden: true, value: (r) => r.business?.id },
  { id: 'partners', title: 'BMs parceiros', group: 'Acesso', type: 'list', width: 190, value: (r) => r.partners || [] },
  { id: 'kind', title: 'Tipo', type: 'text', width: 110, filter: 'select', value: (r) => (r.business ? 'Empresa' : r.is_personal ? 'Pessoal' : '') },
  { id: 'owner', title: 'ID do dono', type: 'id', width: 160, hidden: true, value: (r) => r.owner },
  { id: 'reason', title: 'Motivo do bloqueio', type: 'text', width: 190, filter: 'select', value: (r) => REASON[r.disable_reason] ?? `Código ${r.disable_reason}` },
  { id: 'country', title: 'País', type: 'text', width: 80, filter: 'select', value: (r) => r.business_country_code },
  { id: 'timezone', title: 'Fuso horário', type: 'text', width: 170, hidden: true, value: (r) => r.timezone_name },
  { id: 'created', title: 'Criada em', type: 'date', width: 120, value: (r) => r.created_time },
]
