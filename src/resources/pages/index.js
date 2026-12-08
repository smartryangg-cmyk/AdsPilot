// Recursos: Páginas e posts das Páginas (Pages API oficial).
// O token de cada Página fica num mapa em memória (common.js), nunca nas linhas.
import { mapLimit, notes, myBusinessUsers, soft } from '../shared.js'
import { pageColumns, postColumns, postState } from './columns.jsx'
import { pageToken, rememberTokens, pickFields } from './common.js'
import { PAGE_FIELDS, POST_FIELDS, loadAccess, loadActivity, loadInsights, loadWebhooks, shapePage, shapePost } from './data.js'
import pageUtilities from './utilities.js'
import postUtilities from './postUtilities.js'

const pageOpt = async (api, id, signal) => ({ token: await pageToken(api, id, signal), signal })

const pages = {
  id: 'pages',
  tabGroup: 'pages',
  tabLabel: 'Páginas',
  title: 'Minhas páginas',
  subtitle: 'Páginas que seu token administra: público, papel, BM, pessoas, parceiros e atividade',
  nav: { group: 'Páginas', label: 'Minhas páginas', icon: '⚑', order: 10 },
  exportName: 'paginas',
  rowId: (row) => row.id,

  async load(api, { signal } = {}) {
    const [list, mine] = await Promise.all([api.list('me/accounts', { fields: PAGE_FIELDS }, { signal }), myBusinessUsers(api)])
    rememberTokens(list)
    const saved = notes.all('pages')
    const rows = list.map(shapePage)
    await mapLimit(rows, 4, async (p) => {
      const opt = await pageOpt(api, p.id, signal)
      const [access, activity] = await Promise.all([loadAccess(api, p, opt), loadActivity(api, p, opt)])
      Object.assign(p, access, activity)
      p.note = saved[p.id] || ''
      p.my_user = mine[p.business?.id] || null
    })
    return rows
  },

  reloadGroups: [
    { id: 'dados', title: 'Dados, papel e perfil' },
    { id: 'acesso', title: 'Pessoas e parceiros' },
    { id: 'atividade', title: 'Mensagens não lidas e último post' },
    { id: 'insights', title: 'Alcance e engajamento (28 dias)' },
    { id: 'webhooks', title: 'Webhooks do app' },
  ],
  async reloadInfo(api, row, groups, { signal } = {}) {
    const all = !groups.length
    const has = (g) => all || groups.includes(g)
    const opt = await pageOpt(api, row.id, signal)
    const patch = {}
    if (has('dados')) Object.assign(patch, shapePage(await api.get(row.id, { fields: PAGE_FIELDS }, opt)), { check_error: null })
    const cur = { ...row, ...patch }
    if (has('acesso')) Object.assign(patch, await loadAccess(api, cur, opt))
    if (has('atividade')) Object.assign(patch, await loadActivity(api, cur, opt))
    if (has('insights')) Object.assign(patch, await soft(loadInsights(api, cur, opt), {}))
    if (has('webhooks')) patch.webhooks = await soft(loadWebhooks(api, cur, opt), null)
    return patch
  },

  columns: pageColumns,
  filters: [
    { id: 'publicada', title: 'Visibilidade', options: [{ value: 'sim', label: 'Publicadas' }, { value: 'nao', label: 'Despublicadas' }], test: (r, v) => (v === 'sim') === (r.is_published !== false) },
    { id: 'papel', title: 'Meu papel', options: [{ value: 'total', label: 'Controle total' }, { value: 'parcial', label: 'Acesso parcial' }], test: (r, v) => (v === 'total') === !!r.tasks?.includes('MANAGE') },
    { id: 'bm', title: 'BM', options: [{ value: 'com', label: 'Em um BM' }, { value: 'sem', label: 'Fora de BM' }], test: (r, v) => (v === 'com') === !!r.business?.id },
    { id: 'instagram', title: 'Instagram', options: [{ value: 'com', label: 'Com Instagram' }, { value: 'sem', label: 'Sem Instagram' }], test: (r, v) => (v === 'com') === !!r.instagram_business_account?.id },
    { id: 'mensagens', title: 'Mensagens', options: [{ value: 'nao-lidas', label: 'Com não lidas' }, { value: 'em-dia', label: 'Em dia' }], test: (r, v) => (v === 'nao-lidas') === Number(r.unread || 0) > 0 },
  ],
  copyOptions: [
    { id: 'idnome', title: 'ID | Nome', get: (r) => `${r.id} | ${r.name}` },
    { id: 'link', title: 'link da Página', get: (r) => r.link || null },
    { id: 'username', title: 'nome de usuário', get: (r) => r.username || null },
    { id: 'bm', title: 'BM dono', get: (r) => (r.business ? `${r.business.id} | ${r.business.name}` : null) },
    { id: 'pessoas', title: 'pessoas do BM', get: (r) => (r.people || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'parceiros', title: 'BMs parceiros', get: (r) => (r.partners || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'instagram', title: 'Instagram conectado', get: (r) => (r.instagram_business_account ? `${r.instagram_business_account.id} | @${r.instagram_business_account.username || ''}` : null) },
  ],
  utilities: pageUtilities,
  unavailable: [
    { title: 'Aceitar convites de Página', reason: 'api', note: 'Convites pendentes só se aceitam na interface da Meta.' },
    { title: 'Renomear Página', reason: 'api', note: 'O nome não é campo atualizável na API oficial; a troca passa por análise da Meta.' },
    { title: 'Nome de usuário, apelidos, categoria por palavra-chave e botão de ação', reason: 'api', note: 'Nome de usuário e apelidos não têm endpoint oficial; categoria e botão de ação ficam fora até confirmação na referência v26.0.' },
    { title: 'Qualidade, recomendação e monetização da Página', reason: 'api', note: 'Esses estados não são expostos pela Graph API.' },
    { title: 'UID alternativo e data de criação da Página', reason: 'api', note: 'Não constam nos campos oficiais do nó Page.' },
    { title: 'Convidar administradores por UID (Share Page)', reason: 'api', note: 'Exige a senha da conta do Facebook. O AdsPilot nunca pede senha; use “Atribuir pessoas do BM”.' },
    { title: 'Sair da Página e remover admins fora de BM', reason: 'api', note: 'Só existe para Páginas clássicas ou com senha. Dentro do BM, use “Remover pessoas do BM”.' },
    { title: 'Links de compartilhamento de Página para parceiros', reason: 'api', note: 'A API oficial compartilha por ID de BM, não por link.' },
    { title: 'Reativar Páginas desativadas ou aguardando exclusão', reason: 'api', note: 'Só despublicada ↔ publicada é possível pela API.' },
    { title: 'Remover foto de perfil ou capa', reason: 'api', note: 'Não há endpoint oficial para remover; só para enviar.' },
    { title: 'Vincular Instagram à Página', reason: 'api', note: 'O vínculo usa login do Instagram, fora da API oficial. A leitura do vínculo está na coluna Instagram.' },
    { title: 'Criar Páginas em massa', reason: 'escopo', note: 'Criação em lote com nomes sorteados é uso abusivo.' },
    { title: 'Curtir, seguir ou convidar em massa', reason: 'escopo', note: 'Engajamento artificial com várias identidades e seguir Páginas de terceiros em lote.' },
    { title: 'Varredura de UIDs de quem interagiu', reason: 'escopo', note: 'Coleta de dados de pessoas.' },
    { title: 'Agir em Páginas de terceiros', reason: 'escopo', note: 'Só Páginas que o seu token administra.' },
  ],
}

const pageposts = {
  id: 'pageposts',
  tabGroup: 'pages',
  tabLabel: 'Posts',
  title: 'Posts das páginas',
  subtitle: 'Posts publicados e agendados de todas as Páginas do token',
  exportName: 'posts-das-paginas',
  rowId: (row) => row.id,

  async load(api, { signal } = {}) {
    const list = await api.list('me/accounts', { fields: 'id,name,access_token' }, { signal })
    rememberTokens(list)
    const perPage = await mapLimit(list, 4, async (pg) => {
      const opt = { token: pg.access_token, signal, max: 200 }
      const [scheduled, published] = await Promise.all([
        soft(api.list(`${pg.id}/scheduled_posts`, { fields: POST_FIELDS }, opt), []),
        soft(api.list(`${pg.id}/published_posts`, { fields: POST_FIELDS }, opt), []),
      ])
      const page = pickFields(pg, 'id,name')
      return [...scheduled, ...published].map((p) => shapePost(p, page))
    })
    return perPage.flat()
  },

  columns: postColumns,
  filters: [
    { id: 'situacao', title: 'Situação', options: [{ value: 'Publicado', label: 'Publicados' }, { value: 'Agendado', label: 'Agendados' }, { value: 'Oculto', label: 'Ocultos' }], test: (r, v) => postState(r)[0] === v },
    { id: 'periodo', title: 'Período', options: [{ value: '7', label: 'Últimos 7 dias' }, { value: '30', label: 'Últimos 30 dias' }, { value: '90', label: 'Últimos 90 dias' }], test: (r, v) => !!r.created_time && Date.now() - new Date(r.created_time).getTime() <= Number(v) * 864e5 },
  ],
  copyOptions: [
    { id: 'link', title: 'link permanente', get: (r) => r.permalink_url || null },
    { id: 'texto', title: 'texto do post', get: (r) => r.message || null },
    { id: 'idpagina', title: 'ID | Página', get: (r) => `${r.id} | ${r.page_name}` },
  ],
  utilities: postUtilities,
  unavailable: [
    { title: 'Agendado → rascunho e rascunhos', reason: 'api', note: 'Voltar um agendado para rascunho e listar rascunhos não têm suporte garantido na API.' },
    { title: 'Reagir com várias identidades ou comentar como outras Páginas', reason: 'escopo', note: 'Engajamento artificial. Só a própria Página comenta nos seus posts.' },
    { title: 'Compartilhar posts em grupos ou no perfil pessoal', reason: 'api', note: 'A Groups API foi descontinuada e perfis pessoais não publicam pela API.' },
    { title: 'Fundo colorido e rótulo de IA', reason: 'api', note: 'Não há parâmetro oficial para esses recursos.' },
  ],
}

export default [pages, pageposts]
