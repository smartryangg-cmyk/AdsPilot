// Utilitários da aba Posts (Pages API oficial, sempre com o token da Página do post).
import { fatal } from '../shared.js'
import { asPage, fmtWhen, parseWhen, scheduleError, unix } from './common.js'
import { POST_FIELDS, shapePost } from './data.js'

const isScheduled = (r) => r.is_published === false
const needPublished = (ctx, r) => { if (isScheduled(r)) ctx.skip('Post ainda não publicado (agendado)') }
const plus = (x, n) => ({ ...(x || {}), summary: { ...(x?.summary || {}), total_count: Number(x?.summary?.total_count || 0) + n } })

export default [
  {
    id: 'recarregar', title: 'Recarregar números', group: 'Consulta',
    description: 'Lê de novo texto, situação, reações, comentários e compartilhamentos.',
    guide: 'Consulta cada post na Meta. Não altera nada.\n\nPost que sumiu (excluído fora do AdsPilot) termina com erro.',
    fields: [],
    async run(ctx, row) {
      const p = shapePost(await ctx.api.get(row.id, { fields: POST_FIELDS }, await asPage(ctx, row.page_id)), { id: row.page_id, name: row.page_name })
      const n = (x) => Number(x?.summary?.total_count ?? x?.count ?? 0).toLocaleString('pt-BR')
      return { message: `${n(p.reactions)} reações · ${n(p.comments)} comentários · ${n(p.shares)} compart.`, patch: p }
    },
  },
  {
    id: 'editar-texto', title: 'Editar texto', group: 'Conteúdo',
    description: 'Troca o texto dos posts: localizar e substituir, ou texto novo por lista.',
    guide: 'Dois modos:\n\n- **Localizar e substituir**: troca todas as ocorrências; post sem o trecho é pulado.\n- **Texto novo**: cada post recebe uma linha da lista, na ordem da grade.\n\nVale para posts publicados e agendados. Mídia e link do post não mudam.',
    fields: [
      { id: 'modo', type: 'select', label: 'Modo', default: 'substituir', options: [{ value: 'substituir', label: 'Localizar e substituir' }, { value: 'novo', label: 'Texto novo (lista)' }] },
      { id: 'de', type: 'text', label: 'Localizar', required: true, showIf: (c) => c.modo === 'substituir' },
      { id: 'para', type: 'text', label: 'Substituir por', help: 'Vazio apaga o trecho.', showIf: (c) => c.modo === 'substituir' },
      { id: 'textos', type: 'list', label: 'Textos novos', listHelp: 'um texto por linha', showIf: (c) => c.modo === 'novo' },
    ],
    async run(ctx, row, cfg) {
      let message
      if (cfg.modo === 'novo') {
        message = ctx.pick('textos')
        if (!message) ctx.skip('Sem texto na lista para este post')
      } else {
        const cur = String(row.message || '')
        if (!cur.includes(cfg.de)) ctx.skip('Trecho não encontrado neste post')
        message = cur.split(cfg.de).join(cfg.para || '')
      }
      if (message === row.message) ctx.skip('Texto já é este')
      if (!message.trim()) throw fatal('O texto ficaria vazio')
      await ctx.api.post(row.id, { message }, await asPage(ctx, row.page_id))
      return { message: 'Texto alterado', patch: { message } }
    },
  },
  {
    id: 'ocultar', title: 'Ocultar ou mostrar na linha do tempo', group: 'Conteúdo',
    description: 'Esconde o post da linha do tempo da Página sem excluí-lo, ou mostra de novo.',
    guide: 'O post oculto continua existindo (e pode seguir em anúncios), só não aparece na Página.\n\nPosts agendados são pulados.',
    fields: [{ id: 'acao', type: 'select', label: 'Ação', default: 'ocultar', options: [{ value: 'ocultar', label: 'Ocultar' }, { value: 'mostrar', label: 'Mostrar' }] }],
    async run(ctx, row, cfg) {
      needPublished(ctx, row)
      const hide = cfg.acao === 'ocultar'
      if (!!row.is_hidden === hide) ctx.skip(hide ? 'Já está oculto' : 'Já está visível')
      await ctx.api.post(row.id, { is_hidden: hide }, await asPage(ctx, row.page_id))
      return { message: hide ? 'Oculto da linha do tempo' : 'Visível na linha do tempo', patch: { is_hidden: hide } }
    },
  },
  {
    id: 'publicar-agora', title: 'Publicar agora (agendados)', group: 'Agendamento',
    description: 'Publica na hora os posts agendados selecionados.',
    guide: 'Só age em posts **agendados**; os já publicados são pulados.\n\nDepois de publicado, o post não volta a ser agendado.',
    fields: [],
    async run(ctx, row) {
      if (!isScheduled(row)) ctx.skip('Já publicado')
      await ctx.api.post(row.id, { is_published: true }, await asPage(ctx, row.page_id))
      const now = new Date().toISOString()
      return { message: 'Publicado agora', patch: { is_published: true, scheduled_publish_time: null, created_time: now } }
    },
  },
  {
    id: 'reagendar', title: 'Reagendar', group: 'Agendamento',
    description: 'Muda a data e a hora dos posts agendados.',
    guide: 'Informe a nova data e hora (de 10 minutos a 30 dias à frente). O intervalo soma minutos a cada post seguinte, na ordem da grade.\n\nPosts já publicados são pulados.',
    fields: [
      { id: 'quando', type: 'text', label: 'Nova data e hora', placeholder: 'dd/mm/aaaa hh:mm', required: true },
      { id: 'intervalo', type: 'number', label: 'Minutos entre um post e o seguinte', default: 0, min: 0 },
    ],
    validate: (c) => (c.quando && !parseWhen(c.quando) ? { quando: 'Use dd/mm/aaaa hh:mm' } : {}),
    async run(ctx, row, cfg) {
      if (!isScheduled(row)) ctx.skip('Já publicado: não dá para reagendar')
      const when = new Date(parseWhen(cfg.quando).getTime() + ctx.index * Number(cfg.intervalo || 0) * 60e3)
      const err = scheduleError(when)
      if (err) throw fatal(err)
      await ctx.api.post(row.id, { scheduled_publish_time: unix(when) }, await asPage(ctx, row.page_id))
      return { message: `Reagendado para ${fmtWhen(when.toISOString())}`, patch: { scheduled_publish_time: when.toISOString() } }
    },
  },
  {
    id: 'comentar', title: 'Comentar como a Página', group: 'Conteúdo',
    description: 'Deixa um comentário da própria Página em cada post, com textos distribuídos.',
    guide: 'O comentário sai com a identidade da Página dona do post (nunca com outras Páginas ou perfis).\n\nCada post recebe uma linha da lista. Posts agendados são pulados.',
    fields: [{ id: 'textos', type: 'list', label: 'Comentários', listHelp: 'um comentário por linha' }],
    async run(ctx, row) {
      needPublished(ctx, row)
      const message = ctx.pick('textos')
      if (!message) ctx.skip('Sem comentário na lista para este post')
      const r = await ctx.api.post(`${row.id}/comments`, { message }, await asPage(ctx, row.page_id))
      return { message: `Comentado (${r.id})`, patch: { comments: plus(row.comments, 1) } }
    },
  },
  {
    id: 'excluir', title: 'Excluir posts', group: 'Conteúdo', danger: true,
    description: 'Apaga os posts selecionados da Página. Não pode ser desfeito.',
    guide: 'A exclusão é **definitiva**: reações e comentários vão junto.\n\nSe quiser só tirar da vista, use “Ocultar ou mostrar na linha do tempo”.\n\nDepois, use **Atualizar dados** para tirar as linhas excluídas da grade.',
    fields: [],
    async run(ctx, row) {
      await ctx.api.del(row.id, {}, await asPage(ctx, row.page_id))
      return { message: 'Excluído', patch: { deleted: true } }
    },
  },
]
