// Utilitários de contas de anúncio (Marketing API oficial).
import { matchScope } from '../../core/scope.js'
import { AD_ROLES, AD_ROLE_OPTIONS, cleanIds, fatal, fmtMoney, notes } from '../shared.js'
import { STATUS, REASON } from './columns.jsx'

const needBm = (row) => { if (!row.business?.id) throw fatal('Conta pessoal, sem BM: pessoas e parceiros só existem em contas de BM') }
const refreshPeople = async (api, row) => api.list(`${row.id}/assigned_users`, { business: row.business.id, fields: 'id,name,tasks' })
const refreshPartners = async (api, row) => api.list(`${row.id}/agencies`, { fields: 'id,name,permitted_tasks' })

// roda uma ação para cada item, sem parar no primeiro erro; devolve { ok, fail: [mensagens] }
async function each(ctx, items, fn, label = (i) => i.name || i.id || i) {
  let ok = 0
  const fail = []
  for (const item of items) {
    if (ctx.signal.aborted) break
    try { await fn(item); ok++; ctx.log(`${label(item)}: feito`) } catch (e) { fail.push(`${label(item)}: ${e.message}`); ctx.log(`${label(item)}: ${e.message}`) }
  }
  return { ok, fail }
}
const finish = (res, okText, extra = {}) => {
  if (res.fail.length && !res.ok) throw fatal(res.fail[0])
  if (res.fail.length) throw fatal(`${okText(res.ok)}, ${res.fail.length} falha(s). Primeira: ${res.fail[0]}`)
  return { message: okText(res.ok), ...extra }
}

export default [
  {
    id: 'verificar', title: 'Verificar situação', group: 'Consulta',
    description: 'Lê de novo status, motivo de bloqueio e saldo de cada conta.',
    guide: 'Consulta a Meta e atualiza as colunas de status, motivo, saldo e limite.\n\nNão altera nada na conta. Use antes de qualquer ação em lote para trabalhar com dados frescos.',
    fields: [],
    async run(ctx, row) {
      const a = await ctx.api.get(row.id, { fields: 'account_status,disable_reason,balance,amount_spent,spend_cap' }, { signal: ctx.signal })
      const patch = { account_status: a.account_status, disable_reason: a.disable_reason, balance: a.balance, amount_spent: a.amount_spent, spend_cap: a.spend_cap }
      const st = STATUS[a.account_status]?.[0] || `Status ${a.account_status}`
      return { message: a.account_status === 1 ? 'LIVE · Ativa' : `DIE · ${st}${REASON[a.disable_reason] ? ` (${REASON[a.disable_reason]})` : ''}`, patch }
    },
  },
  {
    id: 'renomear', title: 'Renomear contas', group: 'Dados da conta',
    description: 'Dá um nome novo a cada conta a partir de uma lista.',
    guide: 'Cole os nomes, um por linha. Cada conta selecionada recebe um nome, na ordem da grade.\n\n- **Sufixo** ajuda a diferenciar contas com o mesmo nome base.\n- Conta cujo nome novo é igual ao atual é pulada.\n\nNão mexe em campanhas, orçamento nem pagamento.',
    fields: [
      { id: 'nomes', type: 'list', label: 'Nomes novos', listHelp: 'um nome por linha' },
      { id: 'sufixo', type: 'select', label: 'Sufixo', default: 'nenhum', options: [{ value: 'nenhum', label: 'Nenhum' }, { value: 'seq', label: 'Número em sequência' }, { value: 'data', label: 'Data de hoje' }, { value: 'rand', label: '6 dígitos aleatórios' }] },
      { id: 'inicio', type: 'number', label: 'Sequência começa em', default: 1, min: 0, showIf: (c) => c.sufixo === 'seq' },
    ],
    async run(ctx, row, cfg) {
      const base = ctx.pick('nomes')
      if (!base) ctx.skip('Sem nome na lista para esta conta')
      const suf = cfg.sufixo === 'seq' ? ` ${Number(cfg.inicio || 0) + ctx.index}` : cfg.sufixo === 'data' ? ` ${new Date().toLocaleDateString('pt-BR')}` : cfg.sufixo === 'rand' ? ` ${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}` : ''
      const name = `${base}${suf}`
      if (name === row.name) ctx.skip('Já tem este nome')
      await ctx.api.post(row.id, { name }, { signal: ctx.signal })
      return { message: `Renomeada para “${name}”`, patch: { name } }
    },
  },
  {
    id: 'nota', title: 'Anotar contas', group: 'Dados da conta',
    description: 'Grava uma nota sua na coluna Nota. Fica só neste navegador.',
    guide: 'A nota não vai para a Meta: é uma anotação local, útil para marcar cliente, lote ou situação.\n\nDeixe o texto vazio para apagar a nota das contas selecionadas.',
    fields: [{ id: 'texto', type: 'text', label: 'Nota', placeholder: 'ex.: cliente Aurora · lote 3' }],
    async run(ctx, row, cfg) {
      const text = String(cfg.texto || '').trim()
      notes.set('ads', row.id, text)
      return { message: text ? 'Nota gravada' : 'Nota apagada', patch: { note: text } }
    },
  },
  {
    id: 'limite', title: 'Limite de gasto da conta', group: 'Financeiro',
    description: 'Define ou remove o teto de gasto, ou zera o valor já gasto.',
    guide: 'O limite de gasto pausa todos os anúncios quando o total gasto chega ao teto.\n\n- **Definir**: valor na moeda de cada conta.\n- **Zerar o gasto acumulado**: recomeça a contagem sem mudar o teto.\n- **Remover**: a conta fica sem teto.\n\nA Meta pode recusar o valor em contas desativadas.',
    fields: [
      { id: 'acao', type: 'select', label: 'Ação', default: 'definir', options: [{ value: 'definir', label: 'Definir limite' }, { value: 'zerar', label: 'Zerar o gasto acumulado' }, { value: 'remover', label: 'Remover limite' }] },
      { id: 'valor', type: 'money', label: 'Novo limite (na moeda da conta)', min: 1, showIf: (c) => c.acao === 'definir' },
    ],
    validate: (c) => (c.acao === 'definir' && !(Number(c.valor) > 0) ? { valor: 'Informe um valor maior que zero' } : {}),
    async run(ctx, row, cfg) {
      const o = { signal: ctx.signal }
      if (cfg.acao === 'zerar') {
        await ctx.api.post(row.id, { spend_cap_action: 'reset' }, o)
        return { message: 'Gasto acumulado zerado', patch: { amount_spent: '0' } }
      }
      if (cfg.acao === 'remover') {
        if (!Number(row.spend_cap || 0)) ctx.skip('Já está sem limite')
        await ctx.api.post(row.id, { spend_cap_action: 'delete' }, o)
        return { message: 'Limite removido', patch: { spend_cap: '' } }
      }
      // a API recebe o valor em unidade da moeda e devolve em centavos — verificar em conta real
      await ctx.api.post(row.id, { spend_cap: Number(cfg.valor) }, o)
      const cents = String(Math.round(Number(cfg.valor) * 100))
      return { message: `Limite: ${fmtMoney(cents, row.currency)}`, patch: { spend_cap: cents } }
    },
  },
  {
    id: 'conceder', title: 'Conceder acesso a pessoas', group: 'Pessoas',
    description: 'Dá acesso à conta para pessoas do BM dono, com o papel escolhido.',
    guide: 'Cole os IDs de usuário do BM, um por linha (copie da tela de BMs, opção “pessoas”).\n\nA pessoa precisa pertencer ao BM dono da conta. Para alguém de fora, convide primeiro pelo BM.\n\nQuem já tem acesso tem o papel atualizado.',
    fields: [
      { id: 'pessoas', type: 'textarea', label: 'IDs de usuário do BM', required: true, placeholder: 'um por linha; aceita "ID | Nome"' },
      { id: 'papel', type: 'select', label: 'Papel', default: 'advertiser', options: AD_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needBm(row)
      const ids = cleanIds(cfg.pessoas)
      const res = await each(ctx, ids, (user) => ctx.api.post(`${row.id}/assigned_users`, { user, tasks: AD_ROLES[cfg.papel].tasks }, { signal: ctx.signal }))
      const people = res.ok ? await refreshPeople(ctx.api, row) : row.people
      if (res.ok) ctx.patch({ people })
      return finish(res, (n) => `${n} pessoa(s) com acesso de ${AD_ROLES[cfg.papel].label.toLowerCase()}`)
    },
  },
  {
    id: 'remover-pessoas', title: 'Remover pessoas', group: 'Pessoas', danger: true,
    description: 'Tira o acesso de pessoas à conta. Você nunca é removido.',
    guide: 'Escolha quem sai: todos, por ID ou por nome. As **exceções** nunca são removidas.\n\nSeu próprio usuário é sempre preservado. Para sair de uma conta, use “Sair da conta”.\n\nQuem perde o acesso só volta com nova atribuição.',
    fields: [{ id: 'quem', type: 'scope', label: 'Quem remover', scopeLabel: 'pessoas' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const current = await refreshPeople(ctx.api, row)
      const targets = matchScope(cfg.quem, current).filter((p) => p.id !== row.my_user)
      if (!targets.length) ctx.skip('Ninguém a remover nesta conta')
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/assigned_users`, { user: p.id }, { signal: ctx.signal }))
      ctx.patch({ people: await refreshPeople(ctx.api, row) })
      return finish(res, (n) => `${n} pessoa(s) removida(s)`)
    },
  },
  {
    id: 'sair', title: 'Sair da conta', group: 'Pessoas', danger: true,
    description: 'Remove o seu próprio acesso às contas selecionadas.',
    guide: 'Depois de sair, a conta some para você e só volta com novo convite.\n\nSó sai se houver **outro administrador** na conta, para ela não ficar sem gestor.',
    fields: [],
    async run(ctx, row) {
      needBm(row)
      if (!row.my_user) throw fatal('Não achei seu usuário neste BM')
      const current = await refreshPeople(ctx.api, row)
      if (!current.some((p) => p.id === row.my_user)) ctx.skip('Você não está atribuído a esta conta')
      if (!current.some((p) => p.id !== row.my_user && p.tasks?.includes('MANAGE'))) throw fatal('Você é o único administrador: adicione outro antes de sair')
      await ctx.api.del(`${row.id}/assigned_users`, { user: row.my_user }, { signal: ctx.signal }) // verificar em conta real se a auto-remoção é aceita
      return { message: 'Você saiu da conta', patch: { people: current.filter((p) => p.id !== row.my_user), user_tasks: [] } }
    },
  },
  {
    id: 'parceiro', title: 'Compartilhar com BM parceiro', group: 'Parceiros',
    description: 'Dá a outros BMs acesso à conta, sem transferir a posse.',
    guide: 'Cole os IDs dos BMs parceiros, um por linha. A conta continua sendo do BM dono.\n\nO papel define o que o parceiro pode fazer: administrar, anunciar ou só analisar.',
    fields: [
      { id: 'bms', type: 'textarea', label: 'IDs dos BMs parceiros', required: true, placeholder: 'um por linha' },
      { id: 'papel', type: 'select', label: 'Papel do parceiro', default: 'advertiser', options: AD_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needBm(row)
      const ids = cleanIds(cfg.bms).filter((id) => id !== row.business.id)
      if (!ids.length) ctx.skip('Nenhum BM diferente do dono na lista')
      const res = await each(ctx, ids, (business) => ctx.api.post(`${row.id}/agencies`, { business, permitted_tasks: AD_ROLES[cfg.papel].tasks }, { signal: ctx.signal })) // verificar em conta real
      if (res.ok) ctx.patch({ partners: await refreshPartners(ctx.api, row) })
      return finish(res, (n) => `Compartilhada com ${n} BM(s)`)
    },
  },
  {
    id: 'remover-parceiro', title: 'Remover BM parceiro', group: 'Parceiros', danger: true,
    description: 'Encerra o compartilhamento da conta com BMs parceiros.',
    guide: 'Escolha os parceiros: todos, por ID ou por nome. O parceiro removido perde a visão e a operação da conta na hora.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais parceiros', scopeLabel: 'BMs parceiros' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const targets = matchScope(cfg.quais, await refreshPartners(ctx.api, row))
      if (!targets.length) ctx.skip('Nenhum parceiro a remover nesta conta')
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/agencies`, { business: p.id }, { signal: ctx.signal }))
      ctx.patch({ partners: await refreshPartners(ctx.api, row) })
      return finish(res, (n) => `${n} parceiro(s) removido(s)`)
    },
  },
  {
    id: 'criar-campanha', title: 'Criar campanha pausada', group: 'Campanhas',
    description: 'Cria a mesma campanha, pausada, em cada conta selecionada.',
    guide: 'Cria só a **campanha** (sem conjuntos nem anúncios), sempre pausada, para você completar no Gerenciador.\n\nÚtil para padronizar nomes e objetivos em várias contas de uma vez.',
    fields: [
      { id: 'nome', type: 'text', label: 'Nome da campanha', required: true, placeholder: '[VENDAS] Nome' },
      { id: 'objetivo', type: 'select', label: 'Objetivo', default: 'OUTCOME_SALES', options: [['OUTCOME_SALES', 'Vendas'], ['OUTCOME_LEADS', 'Cadastros'], ['OUTCOME_TRAFFIC', 'Tráfego'], ['OUTCOME_ENGAGEMENT', 'Engajamento'], ['OUTCOME_AWARENESS', 'Reconhecimento'], ['OUTCOME_APP_PROMOTION', 'Promoção de app']].map(([value, label]) => ({ value, label })) },
      { id: 'orcamento', type: 'money', label: 'Orçamento diário da campanha (opcional)', help: 'Vazio = orçamento definido no conjunto.' },
    ],
    async run(ctx, row, cfg) {
      const params = { name: cfg.nome.trim(), objective: cfg.objetivo, status: 'PAUSED', special_ad_categories: [] }
      if (Number(cfg.orcamento) > 0) params.daily_budget = Math.round(Number(cfg.orcamento) * 100)
      const r = await ctx.api.post(`${row.id}/campaigns`, params, { signal: ctx.signal })
      return { message: `Campanha criada (${r.id})` }
    },
  },
  {
    id: 'excluir-campanhas', title: 'Excluir campanhas', group: 'Campanhas', danger: true,
    description: 'Apaga campanhas da conta: todas ou só as pausadas.',
    guide: 'A exclusão **não pode ser desfeita** e leva junto conjuntos e anúncios.\n\nRecomendado: comece por “só as pausadas”.',
    fields: [
      { id: 'quais', type: 'select', label: 'Quais campanhas', default: 'pausadas', options: [{ value: 'pausadas', label: 'Só as pausadas' }, { value: 'todas', label: 'Todas' }] },
      { id: 'filtro', type: 'text', label: 'Só as que contêm no nome (opcional)' },
    ],
    async run(ctx, row, cfg) {
      let list = await ctx.api.list(`${row.id}/campaigns`, { fields: 'id,name,status' }, { signal: ctx.signal })
      if (cfg.quais === 'pausadas') list = list.filter((c) => c.status === 'PAUSED')
      if (cfg.filtro?.trim()) list = list.filter((c) => c.name.toLowerCase().includes(cfg.filtro.trim().toLowerCase()))
      if (!list.length) ctx.skip('Nenhuma campanha para excluir')
      const res = await each(ctx, list, (c) => ctx.api.del(c.id, {}, { signal: ctx.signal }))
      return finish(res, (n) => `${n} campanha(s) excluída(s)`)
    },
  },
]
