// Utilitários de Páginas (Pages API oficial, token da Página; pessoas via BM).
import { matchScope } from '../../core/scope.js'
import { cleanIds, fatal, notes } from '../shared.js'
import { asPage, each, finish, fmtWhen, PAGE_ROLES, PAGE_ROLE_OPTIONS, parseWhen, scheduleError, unix } from './common.js'
import { PAGE_FIELDS, loadInsights, loadWebhooks, shapePage } from './data.js'

const needBm = (row) => { if (!row.business?.id) throw fatal('Página sem BM: pessoas e parceiros só se gerenciam em Páginas de um BM') }
const peopleOf = (api, row, signal) => api.list(`${row.id}/assigned_users`, { business: row.business.id, fields: 'id,name,tasks' }, { signal })
const partnersOf = async (ctx, row) => ctx.api.list(`${row.id}/agencies`, { fields: 'id,name,permitted_tasks' }, await asPage(ctx, row.id))

// campos de "Alterar informações" aceitos por POST /{page-id}, na ordem de execução
const INFO = [
  { id: 'about', label: 'Sobre (texto curto)', help: 'Até 255 caracteres. Uma versão por linha.' },
  { id: 'description', label: 'Descrição', help: 'Uma descrição por linha.' },
  { id: 'website', label: 'Site', help: 'Com http:// ou https://. Um por linha.' },
  { id: 'phone', label: 'Telefone', help: 'Com código do país, ex.: +55 11 4002-8922.' },
  { id: 'emails', label: 'E-mail', help: 'Um por linha.' },
]
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function infoValue(id, raw) {
  const v = String(raw).trim()
  if (id === 'about' && v.length > 255) throw fatal(`Sobre passa de 255 caracteres (${v.length})`)
  if (id === 'website') {
    let u
    try { u = new URL(v) } catch { throw fatal(`Site inválido: ${v}`) }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw fatal(`Site inválido: ${v}`)
    return v
  }
  if (id === 'phone') { if (!/^\+?[\d\s().-]{8,20}$/.test(v)) throw fatal(`Telefone inválido: ${v}`); return v }
  if (id === 'emails') { if (!EMAIL.test(v)) throw fatal(`E-mail inválido: ${v}`); return [v] }
  return v
}

export default [
  {
    id: 'verificar', title: 'Verificar e recarregar dados', group: 'Consulta',
    description: 'Lê de novo nome, situação, público, papel, BM e perfil de cada Página.',
    guide: 'Consulta a Meta com o token de cada Página e atualiza as colunas.\n\nNão altera nada. Página que não responde aparece como **Sem acesso** (token vencido ou papel removido).',
    fields: [],
    async run(ctx, row) {
      let p
      try { p = shapePage(await ctx.api.get(row.id, { fields: PAGE_FIELDS }, await asPage(ctx, row.id))) } catch (e) { ctx.patch({ check_error: e.message }); throw e }
      const patch = { ...p, check_error: null }
      const pub = p.is_published === false ? 'Despublicada' : 'Publicada'
      return { message: `${pub} · ${Number(p.followers_count || 0).toLocaleString('pt-BR')} seguidores`, patch }
    },
  },
  {
    id: 'nota', title: 'Anotar Páginas', group: 'Dados da Página',
    description: 'Grava uma nota sua na coluna Nota. Fica só neste navegador.',
    guide: 'A nota não vai para a Meta: serve para marcar cliente, nicho ou situação.\n\nDeixe vazio para apagar a nota das Páginas selecionadas.',
    fields: [{ id: 'texto', type: 'text', label: 'Nota', placeholder: 'ex.: cliente Aurora · loja' }],
    async run(ctx, row, cfg) {
      const text = String(cfg.texto || '').trim()
      notes.set('pages', row.id, text)
      return { message: text ? 'Nota gravada' : 'Nota apagada', patch: { note: text } }
    },
  },
  {
    id: 'alterar-info', title: 'Alterar informações', group: 'Dados da Página',
    description: 'Troca sobre, descrição, site, telefone e e-mail, com listas distribuídas entre as Páginas.',
    guide: 'Ligue só os itens que quer trocar. Cada item é uma lista: cada Página recebe uma linha, na ordem da grade.\n\n- Ordem em cada Página: sobre, descrição, site, telefone, e-mail. Se um item falha, a Página para ali; o que já foi aplicado fica.\n- Item cuja lista acabou é pulado naquela Página.\n- Precisa do papel **Controle total** na Página.\n\nNome, nome de usuário, apelidos e categoria não mudam pela API oficial.',
    fields: INFO.flatMap((f) => [
      { id: `on_${f.id}`, type: 'checkbox', label: `Trocar ${f.label.split(' (')[0].toLowerCase()}` },
      { id: f.id, type: 'list', label: f.label, help: f.help, showIf: (c) => !!c[`on_${f.id}`] },
    ]),
    validate: (c) => (INFO.some((f) => c[`on_${f.id}`]) ? {} : { on_about: 'Ligue ao menos um item' }),
    async run(ctx, row, cfg) {
      const opt = await asPage(ctx, row.id)
      const patch = {}
      const done = []
      for (const f of INFO) {
        if (!cfg[`on_${f.id}`]) continue
        const raw = ctx.pick(f.id)
        if (raw === undefined) { ctx.log(`${f.label}: lista acabou, pulado`); continue }
        let value
        try {
          value = infoValue(f.id, raw)
          await ctx.api.post(row.id, { [f.id]: value }, opt)
        } catch (e) {
          if (done.length) ctx.patch(patch)
          throw fatal(`${f.label.split(' (')[0]}: ${e.message}${done.length ? ` (já alterado: ${done.join(', ')})` : ''}`)
        }
        patch[f.id] = value
        done.push(f.label.split(' (')[0].toLowerCase())
        ctx.log(`${f.label}: alterado`)
      }
      if (!done.length) ctx.skip('Nenhum item com valor para esta Página')
      return { message: `Alterado: ${done.join(', ')}`, patch }
    },
  },
  {
    id: 'visibilidade', title: 'Publicar ou despublicar Página', group: 'Dados da Página',
    description: 'Tira a Página do ar para visitantes ou põe de volta. Não apaga conteúdo.',
    guide: 'Despublicar esconde a Página de quem não a administra; posts, mensagens e anúncios continuam lá.\n\nPrecisa do papel **Controle total**. Páginas desativadas ou aguardando exclusão não voltam por aqui (só pela Meta).',
    fields: [{ id: 'acao', type: 'select', label: 'Ação', default: 'despublicar', options: [{ value: 'despublicar', label: 'Despublicar' }, { value: 'publicar', label: 'Publicar' }] }],
    async run(ctx, row, cfg) {
      const want = cfg.acao === 'publicar'
      if (row.is_published === want) ctx.skip(want ? 'Já está publicada' : 'Já está despublicada')
      await ctx.api.post(row.id, { is_published: want }, await asPage(ctx, row.id))
      return { message: want ? 'Página publicada' : 'Página despublicada', patch: { is_published: want } }
    },
  },
  {
    id: 'publicar-post', title: 'Publicar post', group: 'Conteúdo',
    description: 'Publica ou agenda um post de texto (com link opcional) em cada Página, com textos distribuídos.',
    guide: 'Cada Página recebe um texto da lista, na ordem da grade. Com **voltar ao início**, a lista se repete.\n\n- **Link**: vira prévia de link no post.\n- **Agendar**: de 10 minutos a 30 dias à frente; o intervalo soma minutos a cada Página seguinte.\n\nConfira o resultado na aba **Posts**.',
    fields: [
      { id: 'textos', type: 'list', label: 'Textos do post', listHelp: 'um post por linha' },
      { id: 'link', type: 'text', label: 'Link (opcional)', placeholder: 'https://…' },
      { id: 'agendar', type: 'checkbox', label: 'Agendar em vez de publicar agora' },
      { id: 'quando', type: 'text', label: 'Data e hora', placeholder: 'dd/mm/aaaa hh:mm', required: true, showIf: (c) => !!c.agendar },
      { id: 'intervalo', type: 'number', label: 'Minutos entre uma Página e a seguinte', default: 0, min: 0, showIf: (c) => !!c.agendar },
    ],
    validate: (c) => {
      const e = {}
      if (c.link && !/^https?:\/\/\S+$/.test(String(c.link).trim())) e.link = 'Use um link com http:// ou https://'
      if (c.agendar && c.quando && !parseWhen(c.quando)) e.quando = 'Use dd/mm/aaaa hh:mm'
      return e
    },
    async run(ctx, row, cfg) {
      const message = ctx.pick('textos')
      if (!message) ctx.skip('Sem texto na lista para esta Página')
      const params = { message }
      if (String(cfg.link || '').trim()) params.link = cfg.link.trim()
      let when = null
      if (cfg.agendar) {
        when = new Date(parseWhen(cfg.quando).getTime() + ctx.index * Number(cfg.intervalo || 0) * 60e3)
        const err = scheduleError(when)
        if (err) throw fatal(err)
        Object.assign(params, { published: false, scheduled_publish_time: unix(when) })
      }
      const r = await ctx.api.post(`${row.id}/feed`, params, await asPage(ctx, row.id))
      if (when) return { message: `Agendado para ${fmtWhen(when.toISOString())} (${r.id})` }
      return { message: `Publicado (${r.id})`, patch: { last_post: new Date().toISOString() } }
    },
  },
  {
    id: 'pessoas', title: 'Atribuir pessoas do BM', group: 'Pessoas',
    description: 'Dá acesso à Página para pessoas do BM dono, com as tarefas do papel escolhido.',
    guide: 'Cole os IDs de usuário do BM, um por linha (copie da tela de BMs, opção “pessoas”).\n\nA pessoa precisa pertencer ao BM dono da Página. Quem já tem acesso recebe o papel novo.\n\nConvites por UID de perfil não existem na API oficial.',
    fields: [
      { id: 'ids', type: 'textarea', label: 'IDs de usuário do BM', required: true, placeholder: 'um por linha; aceita "ID | Nome"' },
      { id: 'papel', type: 'select', label: 'Papel', default: 'editor', options: PAGE_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needBm(row)
      const role = PAGE_ROLES[cfg.papel]
      const res = await each(ctx, cleanIds(cfg.ids), (user) => ctx.api.post(`${row.id}/assigned_users`, { user, tasks: role.tasks, business: row.business.id }, { signal: ctx.signal }))
      if (res.ok) ctx.patch({ people: await peopleOf(ctx.api, row, ctx.signal) })
      return finish(res, (n) => `${n} pessoa(s) com papel ${role.label.toLowerCase()}`)
    },
  },
  {
    id: 'remover-pessoas', title: 'Remover pessoas do BM', group: 'Pessoas', danger: true,
    description: 'Tira o acesso de pessoas do BM à Página. Você nunca é removido.',
    guide: 'Escolha quem sai: todos, por ID ou por nome. As **exceções** nunca saem, e o seu próprio usuário é sempre preservado.\n\nAdmins fora do BM (Páginas antigas) não são alcançados pela API oficial.',
    fields: [{ id: 'quem', type: 'scope', label: 'Quem remover', scopeLabel: 'pessoas' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const current = await peopleOf(ctx.api, row, ctx.signal)
      const targets = matchScope(cfg.quem, current).filter((p) => p.id !== row.my_user)
      if (!targets.length) ctx.skip('Ninguém a remover nesta Página')
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/assigned_users`, { user: p.id, business: row.business.id }, { signal: ctx.signal }))
      ctx.patch({ people: await peopleOf(ctx.api, row, ctx.signal) })
      return finish(res, (n) => `${n} pessoa(s) removida(s)`)
    },
  },
  {
    id: 'parceiro', title: 'Compartilhar com BM parceiro', group: 'Parceiros',
    description: 'Dá a outros BMs acesso à Página, sem transferir a posse.',
    guide: 'Cole os IDs dos BMs parceiros, um por linha. A Página continua no BM dono.\n\nO papel define as tarefas do parceiro. Links de compartilhamento não existem na API oficial.',
    fields: [
      { id: 'bms', type: 'textarea', label: 'IDs dos BMs parceiros', required: true, placeholder: 'um por linha' },
      { id: 'papel', type: 'select', label: 'Papel do parceiro', default: 'advertiser', options: PAGE_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      const ids = cleanIds(cfg.bms).filter((id) => id !== row.business?.id)
      if (!ids.length) ctx.skip('Nenhum BM diferente do dono na lista')
      const opt = await asPage(ctx, row.id)
      const res = await each(ctx, ids, (business) => ctx.api.post(`${row.id}/agencies`, { business, permitted_tasks: PAGE_ROLES[cfg.papel].tasks }, opt)) // verificar em conta real
      if (res.ok) ctx.patch({ partners: await partnersOf(ctx, row) })
      return finish(res, (n) => `Compartilhada com ${n} BM(s)`)
    },
  },
  {
    id: 'remover-parceiro', title: 'Remover BM parceiro', group: 'Parceiros', danger: true,
    description: 'Encerra o compartilhamento da Página com BMs parceiros.',
    guide: 'Escolha os parceiros: todos, por ID ou por nome. O parceiro perde o acesso na hora.\n\nID ou nome sem correspondência termina sem erro, com nada a remover.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais parceiros', scopeLabel: 'BMs parceiros' }],
    async run(ctx, row, cfg) {
      const targets = matchScope(cfg.quais, await partnersOf(ctx, row))
      if (!targets.length) ctx.skip('Nenhum parceiro a remover nesta Página')
      const opt = await asPage(ctx, row.id)
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/agencies`, { business: p.id }, opt)) // verificar em conta real
      ctx.patch({ partners: await partnersOf(ctx, row) })
      return finish(res, (n) => `${n} parceiro(s) removido(s)`)
    },
  },
  {
    id: 'webhooks', title: 'Webhooks do app na Página', group: 'Integração',
    description: 'Assina ou cancela o recebimento de eventos da Página (comentários, mensagens) por este app.',
    guide: 'Necessário para receber eventos em tempo real (resposta automática e caixa de mensagens no servidor).\n\n- **Campos**: separados por vírgula. Comuns: feed, messages, messaging_postbacks, mention.\n- Precisa de papel que modere a Página.\n\nO endereço do webhook se configura no painel do app na Meta.',
    fields: [
      { id: 'acao', type: 'select', label: 'Ação', default: 'assinar', options: [{ value: 'assinar', label: 'Assinar' }, { value: 'cancelar', label: 'Cancelar assinatura' }] },
      { id: 'campos', type: 'text', label: 'Campos', default: 'feed,messages', required: true, showIf: (c) => c.acao === 'assinar' },
    ],
    async run(ctx, row, cfg) {
      const opt = await asPage(ctx, row.id)
      if (cfg.acao === 'cancelar') {
        if (!(await loadWebhooks(ctx.api, row, opt)).length) ctx.skip('Nenhum app assinado nesta Página')
        await ctx.api.del(`${row.id}/subscribed_apps`, {}, opt)
        return { message: 'Assinatura cancelada', patch: { webhooks: [] } }
      }
      const fields = String(cfg.campos).split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
      await ctx.api.post(`${row.id}/subscribed_apps`, { subscribed_fields: fields.join(',') }, opt)
      return { message: `Assinado: ${fields.join(', ')}`, patch: { webhooks: await loadWebhooks(ctx.api, row, opt) } }
    },
  },
  {
    id: 'insights', title: 'Ler alcance e engajamento (28 dias)', group: 'Consulta',
    description: 'Preenche as colunas de alcance e engajamento dos últimos 28 dias.',
    guide: 'Lê os insights da Página com o token dela. Precisa da tarefa **Analisar** na Página.\n\nOs números são os que a Meta fecha por dia; podem atrasar algumas horas.',
    fields: [],
    async run(ctx, row) {
      const r = await loadInsights(ctx.api, row, await asPage(ctx, row.id))
      const n = (v) => (v === null ? '—' : v.toLocaleString('pt-BR'))
      return { message: `Alcance ${n(r.reach_28d)} · engajamento ${n(r.engagement_28d)}`, patch: r }
    },
  },
]
