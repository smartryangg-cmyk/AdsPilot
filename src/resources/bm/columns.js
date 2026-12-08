// Colunas da grade de Business Managers.
export const VERIF = {
  verified: ['Verificado', 'ok'],
  pending_submission: ['Envio pendente', 'warn'],
  pending_need_more_info: ['Precisa de mais informações', 'warn'],
  waiting_for_review: ['Em análise', 'warn'],
  rejected: ['Rejeitado', 'bad'],
  revoked: ['Revogado', 'bad'],
  expired: ['Expirado', 'bad'],
  failed: ['Falhou', 'bad'],
  not_verified: ['Não verificado', 'mute'],
}
export const ROLE_LABEL = {
  ADMIN: 'Administrador', EMPLOYEE: 'Funcionário', FINANCE_EDITOR: 'Editor financeiro', FINANCE_ANALYST: 'Analista financeiro',
  ADS_RIGHTS_REVIEWER: 'Revisor de direitos', DEVELOPER: 'Desenvolvedor', MANAGE: 'Controle total', DEFAULT: 'Acesso básico',
}
export const roleLabel = (r) => ROLE_LABEL[r] || r || ''
const TWO_FA = { none: 'Não exigida', admin_required: 'Exigida para admins', all_required: 'Exigida para todos' }

const n = (a) => (Array.isArray(a) ? a.length : null)
const ids = (a) => (a || []).map((x) => ({ id: x.id, name: x.name || x.email }))
const accLabel = (a) => (a || []).map((x) => ({ id: x.id, name: x.name }))

export const columns = [
  { id: 'status', title: 'Verificação', type: 'status', width: 170, value: (r) => VERIF[r.verification_status]?.[0] || r.verification_status || 'Desconhecido', tone: (r) => VERIF[r.verification_status]?.[1] || 'mute' },
  { id: 'name', title: 'Business Manager', type: 'text', width: 220, pinned: true, value: (r) => r.name },
  { id: 'id', title: 'ID do BM', type: 'id', width: 160, value: (r) => r.id },
  { id: 'note', title: 'Nota', type: 'text', width: 160, value: (r) => r.note },
  { id: 'created', title: 'Criado em', type: 'date', width: 120, value: (r) => r.created_time },
  { id: 'my_role', title: 'Meu papel', type: 'text', width: 140, filter: 'select', value: (r) => roleLabel(r.my_role) || (r.people ? 'Sem acesso de pessoa' : '') },

  { id: 'admins', title: 'Administradores', group: 'Pessoas', type: 'number', width: 150, value: (r) => (r.people ? r.people.filter((p) => p.role === 'ADMIN').length : null) },
  { id: 'employees', title: 'Funcionários', group: 'Pessoas', type: 'number', width: 140, value: (r) => (r.people ? r.people.filter((p) => p.role !== 'ADMIN').length : null) },
  { id: 'people', title: 'Pessoas', group: 'Pessoas', type: 'list', width: 220, value: (r) => (r.people || []).map((p) => ({ id: p.id, name: `${p.name} (${roleLabel(p.role)})` })) },
  { id: 'invites', title: 'Convites pendentes', group: 'Pessoas', type: 'number', width: 180, value: (r) => n(r.invites) },
  { id: 'invites_list', title: 'E-mails convidados', group: 'Pessoas', type: 'list', width: 220, hidden: true, value: (r) => (r.invites || []).map((i) => ({ id: i.id, name: `${i.email} (${roleLabel(i.role)})` })) },
  { id: 'system_users', title: 'Usuários do sistema', group: 'Pessoas', type: 'number', width: 180, value: (r) => n(r.system_users) },
  { id: 'system_users_list', title: 'Lista de usuários do sistema', group: 'Pessoas', type: 'list', width: 220, hidden: true, value: (r) => ids(r.system_users) },

  { id: 'owned_n', title: 'Contas próprias', group: 'Contas de anúncio', type: 'number', width: 150, value: (r) => n(r.owned_accounts) },
  { id: 'owned', title: 'Lista de contas próprias', group: 'Contas de anúncio', type: 'list', width: 230, value: (r) => accLabel(r.owned_accounts) },
  { id: 'owned_live', title: 'Contas próprias ativas', group: 'Contas de anúncio', type: 'number', width: 160, hidden: true, value: (r) => (r.owned_accounts ? r.owned_accounts.filter((a) => a.account_status === 1).length : null) },
  { id: 'client_n', title: 'Contas de clientes', group: 'Contas de anúncio', type: 'number', width: 170, value: (r) => n(r.client_accounts) },
  { id: 'client', title: 'Lista de contas de clientes', group: 'Contas de anúncio', type: 'list', width: 230, hidden: true, value: (r) => accLabel(r.client_accounts) },
  { id: 'pending_n', title: 'Solicitações pendentes', group: 'Contas de anúncio', type: 'number', width: 200, value: (r) => n(r.pending_assets) },
  { id: 'pending', title: 'Lista de solicitações', group: 'Contas de anúncio', type: 'list', width: 230, hidden: true, value: (r) => (r.pending_assets || []).map((p) => ({ id: p.asset_id, name: `${p.name} (${p.kind})` })) },
  { id: 'partners_n', title: 'BMs parceiros', group: 'Contas de anúncio', type: 'number', width: 140, value: (r) => n(r.partners) },
  { id: 'partners', title: 'Lista de BMs parceiros', group: 'Contas de anúncio', type: 'list', width: 220, hidden: true, value: (r) => ids(r.partners) },

  { id: 'pages_n', title: 'Páginas', group: 'Ativos', type: 'number', width: 100, value: (r) => n(r.pages) },
  { id: 'pages', title: 'Lista de Páginas', group: 'Ativos', type: 'list', width: 200, hidden: true, value: (r) => ids(r.pages) },
  { id: 'client_pages_n', title: 'Páginas de clientes', group: 'Ativos', type: 'number', width: 150, hidden: true, value: (r) => n(r.client_pages) },
  { id: 'pixels_n', title: 'Pixels', group: 'Ativos', type: 'number', width: 90, value: (r) => n(r.pixels) },
  { id: 'pixels', title: 'Lista de pixels', group: 'Ativos', type: 'list', width: 200, hidden: true, value: (r) => ids(r.pixels) },
  { id: 'groups_n', title: 'Grupos de ativos', group: 'Ativos', type: 'number', width: 130, hidden: true, value: (r) => n(r.asset_groups) },

  { id: 'vertical', title: 'Segmento', type: 'text', width: 120, hidden: true, filter: 'select', value: (r) => r.vertical },
  { id: 'two_factor', title: 'Autenticação em 2 fatores', type: 'text', width: 190, hidden: true, filter: 'select', value: (r) => TWO_FA[r.two_factor_type] || r.two_factor_type },
]
