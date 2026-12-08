// Utilitários de Business Manager (Business Management API oficial, Graph API v26.0).
import { matchScope } from '../../core/scope.js'
import { AD_ROLES, AD_ROLE_OPTIONS, cleanIds, fatal, notes } from '../shared.js'
import { VERIF, roleLabel } from './columns.js'
import { BM_FIELDS, listClients, listInvites, listOwned, listPages, listPartners, listPeople, listPending, listPixels, listSystemUsers } from './data.js'

// papéis de pessoa no BM (enum `role` de /{business-id}/business_users)
const BM_ROLES = ['ADMIN', 'EMPLOYEE', 'FINANCE_EDITOR', 'FINANCE_ANALYST']
const BM_ROLE_OPTIONS = BM_ROLES.map((value) => ({ value, label: roleLabel(value) }))
// tarefas por tipo de ativo e papel
const ASSET_TASKS = {
  conta: (p) => AD_ROLES[p].tasks,
  pagina: (p) => ({ admin: ['MANAGE', 'CREATE_CONTENT', 'MODERATE', 'ADVERTISE', 'ANALYZE'], advertiser: ['ADVERTISE', 'ANALYZE'], analyst: ['ANALYZE'] })[p], // verificar em conta real
  pixel: (p) => ({ admin: ['EDIT', 'ANALYZE', 'ADVERTISE', 'UPLOAD'], advertiser: ['ADVERTISE', 'ANALYZE'], analyst: ['ANALYZE'] })[p], // verificar em conta real
}
const ASSET_LABEL = { conta: 'conta(s) de anúncio', pagina: 'Página(s)', pixel: 'pixel(s)' }
const CURRENCY_OPTIONS = [['BRL', 'Real (BRL)'], ['USD', 'Dólar americano (USD)'], ['EUR', 'Euro (EUR)'], ['GBP', 'Libra (GBP)'], ['ARS', 'Peso argentino (ARS)'], ['MXN', 'Peso mexicano (MXN)'], ['COP', 'Peso colombiano (COP)']].map(([value, label]) => ({ value, label }))
const TZ_OPTIONS = [['25', 'São Paulo (Brasília)'], ['224', 'Fortaleza'], ['273', 'Recife'], ['249', 'Manaus'], ['7', 'Nova York'], ['6', 'Chicago'], ['1', 'Los Angeles'], ['58', 'Londres'], ['110', 'Lisboa'], ['474', 'UTC']].map(([value, label]) => ({ value, label }))

const EMAIL = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/
const needAdmin = (row) => { if (row.my_role && row.my_role !== 'ADMIN') throw fatal('Você não é administrador deste BM') }

async function each(ctx, items, fn, label = (i) => i.name || i.email || i.id || i) {
  let ok = 0
  const fail = []
  const done = []
  for (const item of items) {
    if (ctx.signal.aborted) break
    try { done.push(await fn(item)); ok++; ctx.log(`${label(item)}: feito`) } catch (e) { fail.push(`${label(item)}: ${e.message}`); ctx.log(`${label(item)}: ${e.message}`) }
  }
  return { ok, fail, done }
}
const finish = (res, okText, extra = {}) => {
  if (res.fail.length && !res.ok) throw fatal(res.fail[0])
  if (res.fail.length) throw fatal(`${okText(res.ok)}, ${res.fail.length} falha(s). Primeira: ${res.fail[0]}`)
  return { message: okText(res.ok), ...extra }
}
const o = (ctx) => ({ signal: ctx.signal })

export default [
  {
    id: 'verificar', title: 'Verificar BMs', group: 'Consulta',
    description: 'Lê de novo nome, verificação e contagens de cada BM.',
    guide: 'Consulta a Meta e atualiza verificação, pessoas, convites, contas, Páginas e pixels da linha.\n\nNão altera nada. BM que não responde aparece com erro: o token perdeu o acesso ou o BM está indisponível.',
    fields: [],
    async run(ctx, row) {
      const d = await ctx.api.get(row.id, { fields: BM_FIELDS }, o(ctx))
      const [people, invites, owned] = await Promise.all([listPeople(ctx.api, row.id, o(ctx)), listInvites(ctx.api, row.id, o(ctx)), listOwned(ctx.api, row.id, o(ctx))])
      const patch = { name: d.name, verification_status: d.verification_status, created_time: d.created_time, people, invites, owned_accounts: owned, my_role: people.find((p) => p.id === row.my_user)?.role || null }
      const st = VERIF[d.verification_status]?.[0] || d.verification_status || 'verificação desconhecida'
      return { message: `Acessível · ${st} · ${people.length} pessoa(s) · ${owned.length} conta(s)`, patch }
    },
  },
  {
    id: 'renomear', title: 'Renomear BMs', group: 'Dados do BM',
    description: 'Dá um nome novo a cada BM a partir de uma lista.',
    guide: 'Cole os nomes, um por linha. Cada BM selecionado recebe um nome, na ordem da grade.\n\n- **Sufixo** numera BMs com o mesmo nome base.\n- BM cujo nome novo é igual ao atual é pulado.\n\nSó administradores do BM podem renomear.',
    fields: [
      { id: 'nomes', type: 'list', label: 'Nomes novos', listHelp: 'um nome por linha' },
      { id: 'sufixo', type: 'select', label: 'Sufixo', default: 'nenhum', options: [{ value: 'nenhum', label: 'Nenhum' }, { value: 'seq', label: 'Número em sequência' }, { value: 'data', label: 'Data de hoje' }] },
      { id: 'inicio', type: 'number', label: 'Sequência começa em', default: 1, min: 0, showIf: (c) => c.sufixo === 'seq' },
    ],
    async run(ctx, row, cfg) {
      const base = ctx.pick('nomes')
      if (!base) ctx.skip('Sem nome na lista para este BM')
      const suf = cfg.sufixo === 'seq' ? ` ${Number(cfg.inicio || 0) + ctx.index}` : cfg.sufixo === 'data' ? ` ${new Date().toLocaleDateString('pt-BR')}` : ''
      const name = `${base}${suf}`
      if (name === row.name) ctx.skip('Já tem este nome')
      await ctx.api.post(row.id, { name }, o(ctx))
      return { message: `Renomeado para “${name}”`, patch: { name } }
    },
  },
  {
    id: 'nota', title: 'Anotar BMs', group: 'Dados do BM',
    description: 'Grava uma nota sua na coluna Nota. Fica só neste navegador.',
    guide: 'A nota não vai para a Meta: é uma anotação local (cliente, lote, situação).\n\nTexto vazio apaga a nota dos BMs selecionados.',
    fields: [{ id: 'texto', type: 'text', label: 'Nota', placeholder: 'ex.: cliente Aurora · contrato 2026' }],
    async run(ctx, row, cfg) {
      const text = String(cfg.texto || '').trim()
      notes.set('bm', row.id, text)
      return { message: text ? 'Nota gravada' : 'Nota apagada', patch: { note: text } }
    },
  },
  {
    id: 'convidar', title: 'Convidar pessoas', group: 'Pessoas',
    description: 'Envia convites por e-mail para entrar no BM, com o papel escolhido.',
    guide: 'Cole os e-mails, um por linha. Cada BM selecionado convida **todos** os e-mails da lista.\n\n- Para dar um papel diferente a um e-mail, escreva `email | admin` (ou `funcionario`).\n- Quem já está no BM ou já tem convite pendente aparece como falha naquela linha, sem afetar os outros.\n\nO convite chega por e-mail e só vale depois que a pessoa aceita. Confira depois na coluna “Convites pendentes”.',
    fields: [
      { id: 'emails', type: 'textarea', label: 'E-mails', required: true, placeholder: 'um por linha; aceita "email | admin"' },
      { id: 'papel', type: 'select', label: 'Papel padrão', default: 'EMPLOYEE', options: BM_ROLE_OPTIONS },
    ],
    validate: (c) => {
      const bad = String(c.emails || '').split(/\r?\n/).map((l) => l.split('|')[0].trim()).filter((e) => e && !EMAIL.test(e))
      return bad.length ? { emails: `E-mail inválido: ${bad[0]}` } : {}
    },
    async run(ctx, row, cfg) {
      needAdmin(row)
      const alias = { admin: 'ADMIN', administrador: 'ADMIN', funcionario: 'EMPLOYEE', 'funcionário': 'EMPLOYEE', employee: 'EMPLOYEE' }
      const items = String(cfg.emails || '').split(/\r?\n/).map((l) => {
        const [email, r] = l.split('|').map((s) => s.trim())
        const role = r ? alias[r.toLowerCase()] || r.toUpperCase() : cfg.papel
        return { email: (email || '').toLowerCase(), role }
      }).filter((i) => i.email)
      // verificar em conta real: o convite usa POST /{business-id}/business_users (email, role)
      const res = await each(ctx, items, (i) => ctx.api.post(`${row.id}/business_users`, { email: i.email, role: i.role }, o(ctx)), (i) => i.email)
      if (res.ok) ctx.patch({ invites: await listInvites(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} convite(s) enviado(s)`)
    },
  },
  {
    id: 'cancelar-convites', title: 'Cancelar convites pendentes', group: 'Pessoas',
    description: 'Cancela convites ainda não aceitos. Quem já entrou não é afetado.',
    guide: 'Escolha os convites: todos, por ID ou por e-mail (o nome aqui é o e-mail). As **exceções** nunca são canceladas.\n\nO link enviado deixa de funcionar na hora.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais convites', scopeLabel: 'convites' }],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const current = await listInvites(ctx.api, row.id, o(ctx))
      const targets = matchScope(cfg.quais, current, { name: (i) => i.email })
      if (!targets.length) ctx.skip('Nenhum convite pendente a cancelar')
      const res = await each(ctx, targets, (i) => ctx.api.del(i.id, {}, o(ctx)), (i) => i.email) // verificar em conta real (DELETE do business role request)
      ctx.patch({ invites: await listInvites(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} convite(s) cancelado(s)`)
    },
  },
  {
    id: 'remover-pessoas', title: 'Remover pessoas', group: 'Pessoas', danger: true,
    description: 'Tira pessoas do BM. Você nunca é removido.',
    guide: 'Escolha quem sai: todos, por ID ou por nome. As **exceções** nunca são removidas.\n\n- Seu próprio usuário é sempre preservado (para sair, use “Sair do BM”).\n- A Meta recusa remover o último administrador.\n\nQuem sai perde o acesso a todos os ativos do BM e só volta com novo convite.',
    fields: [{ id: 'quem', type: 'scope', label: 'Quem remover', scopeLabel: 'pessoas' }],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const current = await listPeople(ctx.api, row.id, o(ctx))
      const targets = matchScope(cfg.quem, current).filter((p) => p.id !== row.my_user)
      if (!targets.length) ctx.skip('Ninguém a remover neste BM')
      const res = await each(ctx, targets, (p) => ctx.api.del(p.id, {}, o(ctx))) // verificar em conta real (DELETE /{business-user-id})
      ctx.patch({ people: await listPeople(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} pessoa(s) removida(s)`)
    },
  },
  {
    id: 'alterar-papel', title: 'Alterar papel de pessoas', group: 'Pessoas',
    description: 'Promove ou rebaixa pessoas do BM. O seu papel não muda.',
    guide: 'Escolha as pessoas (todas, por ID ou por nome) e o papel novo.\n\n- Seu próprio usuário nunca é alterado.\n- Quem já tem o papel é pulado.\n- A Meta recusa rebaixar o último administrador.',
    fields: [
      { id: 'quem', type: 'scope', label: 'Quem', scopeLabel: 'pessoas' },
      { id: 'papel', type: 'select', label: 'Papel novo', default: 'EMPLOYEE', options: BM_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const current = await listPeople(ctx.api, row.id, o(ctx))
      const targets = matchScope(cfg.quem, current).filter((p) => p.id !== row.my_user && p.role !== cfg.papel)
      if (!targets.length) ctx.skip('Ninguém para alterar neste BM')
      const res = await each(ctx, targets, (p) => ctx.api.post(p.id, { role: cfg.papel }, o(ctx))) // verificar em conta real (POST /{business-user-id} role)
      ctx.patch({ people: await listPeople(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} pessoa(s) agora ${roleLabel(cfg.papel).toLowerCase()}`)
    },
  },
  {
    id: 'sair', title: 'Sair do BM', group: 'Pessoas', danger: true,
    description: 'Remove o seu próprio acesso aos BMs selecionados.',
    guide: 'Depois de sair, o BM e seus ativos somem para você e só voltam com novo convite.\n\nSó sai se houver **outro administrador** no BM, para ele não ficar sem gestor.',
    fields: [],
    async run(ctx, row) {
      if (!row.my_user) throw fatal('Não achei seu usuário neste BM')
      const current = await listPeople(ctx.api, row.id, o(ctx))
      if (!current.some((p) => p.id === row.my_user)) ctx.skip('Você já não faz parte deste BM')
      if (!current.some((p) => p.id !== row.my_user && p.role === 'ADMIN')) throw fatal('Você é o único administrador: promova outra pessoa antes de sair')
      await ctx.api.del(row.my_user, {}, o(ctx)) // verificar em conta real
      return { message: 'Você saiu do BM', patch: { people: current.filter((p) => p.id !== row.my_user), my_role: null, my_user: null } }
    },
  },
  {
    id: 'atribuir-ativos', title: 'Atribuir ativos a pessoas', group: 'Pessoas',
    description: 'Dá a pessoas do BM acesso a contas de anúncio, Páginas ou pixels do BM.',
    guide: 'Escolha o tipo de ativo, quais ativos do BM e quais pessoas do BM. Cada pessoa recebe acesso a cada ativo com o papel escolhido.\n\n- Só ativos **próprios** do BM entram.\n- Quem já tem acesso tem o papel atualizado.\n\nPara alguém de fora, convide primeiro com “Convidar pessoas”.',
    fields: [
      { id: 'tipo', type: 'select', label: 'Tipo de ativo', default: 'conta', options: [{ value: 'conta', label: 'Contas de anúncio' }, { value: 'pagina', label: 'Páginas' }, { value: 'pixel', label: 'Pixels' }] },
      { id: 'ativos', type: 'scope', label: 'Quais ativos', scopeLabel: 'ativos' },
      { id: 'pessoas', type: 'scope', label: 'Quais pessoas', scopeLabel: 'pessoas' },
      { id: 'papel', type: 'select', label: 'Papel', default: 'advertiser', options: AD_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      const lister = { conta: listOwned, pagina: listPages, pixel: listPixels }[cfg.tipo]
      const [assets, people] = await Promise.all([lister(ctx.api, row.id, o(ctx)), listPeople(ctx.api, row.id, o(ctx))])
      const a = matchScope(cfg.ativos, assets)
      const p = matchScope(cfg.pessoas, people).filter((x) => x.id !== row.my_user) // nunca rebaixa o seu próprio acesso
      if (!a.length) ctx.skip(`Nenhum(a) ${ASSET_LABEL[cfg.tipo]} no escopo`)
      if (!p.length) ctx.skip('Nenhuma pessoa no escopo')
      const tasks = ASSET_TASKS[cfg.tipo](cfg.papel)
      const pairs = a.flatMap((asset) => p.map((person) => ({ asset, person })))
      const res = await each(ctx, pairs, ({ asset, person }) => ctx.api.post(`${asset.id}/assigned_users`, { user: person.id, tasks, business: row.id }, o(ctx)), ({ asset, person }) => `${person.name} → ${asset.name}`)
      return finish(res, (n) => `${n} acesso(s) em ${a.length} ${ASSET_LABEL[cfg.tipo]}`)
    },
  },
  {
    id: 'criar-conta', title: 'Criar conta de anúncio', group: 'Contas de anúncio',
    description: 'Cria contas de anúncio novas dentro do BM, com moeda e fuso.',
    guide: 'Cria a quantidade pedida em cada BM selecionado. Moeda e fuso **não mudam depois**.\n\n- Com quantidade maior que 1, o nome ganha um número (“Nome 1”, “Nome 2”…).\n- Quando a Meta responde que o BM chegou ao **limite de contas**, as criações daquele BM param ali, sem insistir.\n- A Meta só deixa criar poucas contas por API; acima disso, crie pelo Gerenciador.\n\nA conta nasce sem forma de pagamento: adicione na Meta antes de anunciar.',
    fields: [
      { id: 'nome', type: 'text', label: 'Nome da conta', required: true, placeholder: 'ex.: Cliente Aurora — Vendas' },
      { id: 'quantidade', type: 'number', label: 'Quantidade por BM', default: 1, min: 1, max: 5 },
      { id: 'moeda', type: 'select', label: 'Moeda', default: 'BRL', options: CURRENCY_OPTIONS },
      { id: 'fuso', type: 'select', label: 'Fuso horário', default: '25', options: TZ_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const qty = Math.max(1, Math.min(5, Number(cfg.quantidade) || 1))
      const created = []
      let limitMsg = ''
      for (let i = 1; i <= qty && !ctx.signal.aborted; i++) {
        const name = qty > 1 ? `${cfg.nome.trim()} ${i}` : cfg.nome.trim()
        try {
          const r = await ctx.api.post(`${row.id}/adaccount`, { name, currency: cfg.moeda, timezone_id: Number(cfg.fuso), end_advertiser: row.id, media_agency: 'NONE', partner: 'NONE' }, o(ctx))
          created.push({ id: r.id, name })
          ctx.log(`${name}: criada (${r.id})`)
        } catch (e) {
          if (Number(e.code) === 3979) { limitMsg = 'limite de contas do BM atingido'; ctx.log(`Limite: ${e.message}`); break }
          if (!created.length) throw e
          limitMsg = e.message
          break
        }
      }
      if (created.length) ctx.patch({ owned_accounts: await listOwned(ctx.api, row.id, o(ctx)) })
      if (!created.length) throw fatal(`Nenhuma conta criada: ${limitMsg}`)
      const msg = `${created.length} conta(s) criada(s): ${created.map((c) => c.id).join(', ')}`
      if (limitMsg) throw fatal(`${msg}; parou: ${limitMsg}`)
      return { message: msg }
    },
  },
  {
    id: 'compartilhar-conta', title: 'Compartilhar contas com BM parceiro', group: 'Contas de anúncio',
    description: 'Dá a outros BMs acesso a contas próprias do BM, sem transferir a posse.',
    guide: 'Escolha as contas próprias do BM e cole os IDs dos BMs parceiros, um por linha.\n\nO papel define o que o parceiro pode fazer: administrar, anunciar ou só analisar. A conta continua sendo deste BM.',
    fields: [
      { id: 'contas', type: 'scope', label: 'Quais contas próprias', scopeLabel: 'contas' },
      { id: 'bms', type: 'textarea', label: 'IDs dos BMs parceiros', required: true, placeholder: 'um por linha' },
      { id: 'papel', type: 'select', label: 'Papel do parceiro', default: 'advertiser', options: AD_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      const ids = cleanIds(cfg.bms).filter((id) => id !== row.id)
      if (!ids.length) ctx.skip('Nenhum BM diferente deste na lista')
      const accounts = matchScope(cfg.contas, await listOwned(ctx.api, row.id, o(ctx)))
      if (!accounts.length) ctx.skip('Nenhuma conta própria no escopo')
      const pairs = accounts.flatMap((a) => ids.map((b) => ({ a, b })))
      // verificar em conta real: POST /act_{id}/agencies (business, permitted_tasks)
      const res = await each(ctx, pairs, ({ a, b }) => ctx.api.post(`${a.id}/agencies`, { business: b, permitted_tasks: AD_ROLES[cfg.papel].tasks }, o(ctx)), ({ a, b }) => `${a.name} → ${b}`)
      if (res.ok) ctx.patch({ partners: await listPartners(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} compartilhamento(s) feito(s)`)
    },
  },
  {
    id: 'remover-parceiro', title: 'Remover BM parceiro', group: 'Contas de anúncio', danger: true,
    description: 'Encerra o acesso de BMs parceiros às contas próprias do BM.',
    guide: 'Escolha os parceiros: todos, por ID ou por nome. O parceiro perde a visão e a operação de **todas** as contas deste BM que compartilhava.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais parceiros', scopeLabel: 'BMs parceiros' }],
    async run(ctx, row, cfg) {
      const partners = matchScope(cfg.quais, await listPartners(ctx.api, row.id, o(ctx)))
      if (!partners.length) ctx.skip('Nenhum parceiro a remover neste BM')
      const ids = new Set(partners.map((p) => p.id))
      const owned = await listOwned(ctx.api, row.id, o(ctx))
      const pairs = []
      for (const a of owned) for (const p of await ctx.api.list(`${a.id}/agencies`, { fields: 'id,name' }, o(ctx))) if (ids.has(p.id)) pairs.push({ a, p })
      const res = await each(ctx, pairs, ({ a, p }) => ctx.api.del(`${a.id}/agencies`, { business: p.id }, o(ctx)), ({ a, p }) => `${p.name} ✕ ${a.name}`)
      ctx.patch({ partners: await listPartners(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${partners.length} parceiro(s) removido(s) de ${n} compartilhamento(s)`)
    },
  },
  {
    id: 'solicitar-ativo', title: 'Reivindicar ou pedir acesso a ativos', group: 'Contas de anúncio',
    description: 'Adiciona contas de anúncio ou Páginas ao BM pelo ID, como dono ou como parceiro.',
    guide: 'Cole os IDs, um por linha (contas com ou sem `act_`).\n\n- **Reivindicar** pede a posse: se você administra o ativo, entra na hora; senão, os administradores atuais recebem o pedido.\n- **Pedir acesso** adiciona como ativo de cliente, com o papel escolhido, e espera aprovação do dono.\n\nPedidos aguardando aparecem em “Solicitações pendentes”.',
    fields: [
      { id: 'acao', type: 'select', label: 'Ação', default: 'pedir-conta', options: [{ value: 'pedir-conta', label: 'Pedir acesso a contas de anúncio' }, { value: 'reivindicar-conta', label: 'Reivindicar contas de anúncio' }, { value: 'pedir-pagina', label: 'Pedir acesso a Páginas' }, { value: 'reivindicar-pagina', label: 'Reivindicar Páginas' }] },
      { id: 'ids', type: 'textarea', label: 'IDs', required: true, placeholder: 'um por linha' },
      { id: 'papel', type: 'select', label: 'Papel pedido', default: 'advertiser', options: AD_ROLE_OPTIONS, showIf: (c) => String(c.acao).startsWith('pedir') },
    ],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const conta = cfg.acao.endsWith('conta')
      const ids = cleanIds(cfg.ids, conta ? 'act_' : undefined)
      const edge = { 'pedir-conta': 'client_ad_accounts', 'reivindicar-conta': 'owned_ad_accounts', 'pedir-pagina': 'client_pages', 'reivindicar-pagina': 'owned_pages' }[cfg.acao]
      const status = { CONFIRMED: 0, PENDING: 0 }
      const res = await each(ctx, ids, async (id) => {
        const params = conta ? { adaccount_id: `act_${id}` } : { page_id: id }
        if (cfg.acao === 'pedir-conta') params.permitted_tasks = AD_ROLES[cfg.papel].tasks
        if (cfg.acao === 'pedir-pagina') params.permitted_tasks = ASSET_TASKS.pagina(cfg.papel)
        // verificar em conta real: POST client_ad_accounts tem acesso temporariamente limitado pela Meta
        const r = await ctx.api.post(`${row.id}/${edge}`, params, o(ctx))
        status[r.access_status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING']++
      }, (id) => id)
      ctx.patch({ pending_assets: await listPending(ctx.api, row.id, o(ctx)), ...(conta ? {} : { pages: await listPages(ctx.api, row.id, o(ctx)) }) })
      return finish(res, () => `${status.CONFIRMED} confirmado(s), ${status.PENDING} aguardando aprovação`)
    },
  },
  {
    id: 'cancelar-solicitacoes', title: 'Cancelar solicitações de conta pendentes', group: 'Contas de anúncio',
    description: 'Retira pedidos de posse ou de acesso a contas de anúncio ainda não aprovados.',
    guide: 'Escolha os pedidos: todos, por ID da conta ou por nome da conta. Pedidos já aprovados não aparecem aqui.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais pedidos', scopeLabel: 'pedidos' }],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const pend = (await listPending(ctx.api, row.id, o(ctx))).filter((p) => p.type === 'ad_account')
      const targets = matchScope(cfg.quais, pend, { id: (p) => p.asset_id })
      if (!targets.length) ctx.skip('Nenhum pedido de conta pendente')
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/ad_accounts`, { adaccount_id: p.asset_id }, o(ctx)))
      ctx.patch({ pending_assets: await listPending(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} pedido(s) cancelado(s)`)
    },
  },
  {
    id: 'remover-clientes', title: 'Remover contas de clientes', group: 'Contas de anúncio', danger: true,
    description: 'Tira do BM contas de anúncio compartilhadas por outros BMs. A conta continua com o dono.',
    guide: 'Escolha as contas de clientes: todas, por ID ou por nome. O BM perde o acesso; a conta não é apagada.\n\nPara voltar, é preciso novo compartilhamento do dono.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais contas', scopeLabel: 'contas de clientes' }],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const targets = matchScope(cfg.quais, await listClients(ctx.api, row.id, o(ctx)))
      if (!targets.length) ctx.skip('Nenhuma conta de cliente no escopo')
      const res = await each(ctx, targets, (a) => ctx.api.del(`${row.id}/ad_accounts`, { adaccount_id: a.id }, o(ctx)))
      ctx.patch({ client_accounts: await listClients(ctx.api, row.id, o(ctx)) })
      return finish(res, (n) => `${n} conta(s) de cliente removida(s)`)
    },
  },
  {
    id: 'criar-pixel', title: 'Criar pixel', group: 'Ativos',
    description: 'Cria um pixel novo pertencente ao BM.',
    guide: 'Cada BM selecionado recebe um pixel com o nome da lista (na ordem da grade).\n\nO pixel nasce sem contas ligadas: compartilhe com as contas na tela de Pixels.',
    fields: [{ id: 'nomes', type: 'list', label: 'Nomes dos pixels', listHelp: 'um nome por linha' }],
    async run(ctx, row) {
      needAdmin(row)
      const name = ctx.pick('nomes')
      if (!name) ctx.skip('Sem nome na lista para este BM')
      const r = await ctx.api.post(`${row.id}/adspixels`, { name }, o(ctx))
      return { message: `Pixel “${name}” criado (${r.id})`, patch: { pixels: await listPixels(ctx.api, row.id, o(ctx)) } }
    },
  },
  {
    id: 'criar-usuario-sistema', title: 'Criar usuário do sistema', group: 'Ativos',
    description: 'Cria um usuário do sistema (para integrações) no BM.',
    guide: 'A Meta só permite criar usuário do sistema pela API quando **um aplicativo seu faz parte do BM**; senão, a linha mostra o erro e nada muda.\n\nHá limite de usuários do sistema por BM, e de administradores entre eles.\n\nO token do usuário do sistema se gera nas configurações do BM.',
    fields: [
      { id: 'nome', type: 'text', label: 'Nome', required: true, placeholder: 'ex.: Integração CRM' },
      { id: 'papel', type: 'select', label: 'Papel', default: 'EMPLOYEE', options: [{ value: 'EMPLOYEE', label: 'Funcionário' }, { value: 'ADMIN', label: 'Administrador' }] },
    ],
    async run(ctx, row, cfg) {
      needAdmin(row)
      const r = await ctx.api.post(`${row.id}/system_users`, { name: cfg.nome.trim(), role: cfg.papel }, o(ctx))
      return { message: `Usuário do sistema criado (${r.id})`, patch: { system_users: await listSystemUsers(ctx.api, row.id, o(ctx)) } }
    },
  },
  {
    id: 'grupo-ativos', title: 'Criar grupo de ativos', group: 'Ativos',
    description: 'Cria um grupo de ativos no BM e põe nele as contas e Páginas próprias.',
    guide: 'Grupos de ativos organizam contas e Páginas por cliente ou marca, para atribuir pessoas de uma vez no Gerenciador.\n\nMarque o que entra no grupo novo. Só ativos próprios do BM podem entrar.',
    fields: [
      { id: 'nome', type: 'text', label: 'Nome do grupo', required: true },
      { id: 'contas', type: 'checkbox', label: 'Incluir as contas de anúncio próprias', default: true },
      { id: 'paginas', type: 'checkbox', label: 'Incluir as Páginas próprias', default: true },
    ],
    async run(ctx, row, cfg) {
      needAdmin(row)
      // verificar em conta real: business_asset_groups e contained_adaccounts / contained_pages (asset_id)
      const g = await ctx.api.post(`${row.id}/business_asset_groups`, { name: cfg.nome.trim() }, o(ctx))
      const items = [
        ...(cfg.contas ? (await listOwned(ctx.api, row.id, o(ctx))).map((a) => ({ ...a, edge: 'contained_adaccounts' })) : []),
        ...(cfg.paginas ? (await listPages(ctx.api, row.id, o(ctx))).map((p) => ({ ...p, edge: 'contained_pages' })) : []),
      ]
      const res = await each(ctx, items, (i) => ctx.api.post(`${g.id}/${i.edge}`, { asset_id: i.id }, o(ctx)))
      ctx.patch({ asset_groups: [...(row.asset_groups || []), { id: g.id, name: cfg.nome.trim() }] })
      if (!items.length) return { message: `Grupo criado (${g.id}), vazio` }
      return finish(res, (n) => `Grupo criado (${g.id}) com ${n} ativo(s)`)
    },
  },
]
