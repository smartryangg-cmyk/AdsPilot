// Modo demonstração: Páginas (dados, visibilidade, pessoas do BM, parceiros, webhooks, insights)
// e posts (publicados e agendados: ler, editar, ocultar, publicar agora, reagendar, comentar, excluir).
// Rotas já existentes em base.js (accounts, posts, feed, conversations, messages, post/comment comments GET...) não são registradas aqui.
const ALL = ['MANAGE', 'CREATE_CONTENT', 'MODERATE', 'MESSAGING', 'ADVERTISE', 'ANALYZE']
const WEBHOOK_FIELDS = ['feed', 'messages', 'messaging_postbacks', 'messaging_optins', 'message_deliveries', 'message_reads', 'mention', 'ratings', 'leadgen', 'name', 'picture', 'website', 'email', 'phone']
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()

export function extend(db) {
  const bms = { pg_1: 'bm_1', pg_2: 'bm_2', pg_3: 'bm_3' }
  for (const bm of Object.values(bms)) {
    if (db.get(bm) && !db.get(`${bm}_me`)) db.add('business_user', { id: `${bm}_me`, business_id: bm, name: 'Conta demonstração', email: 'demo@adspilot.example', role: 'ADMIN', is_me: true })
  }
  const extra = {
    pg_1: {
      tasks: ALL, is_published: true, verification_status: 'blue_verified', username: 'lojaaurora', link: 'https://facebook.example/lojaaurora',
      phone: '+55 11 4002-1000', website: 'https://lojaaurora.example', emails: ['contato@lojaaurora.example'],
      about: 'Moda feminina com entrega para todo o Brasil.', description: 'Coleções novas toda semana, troca grátis em 30 dias.',
      instagram_business_account: { id: 'ig_1', username: 'lojaaurora' },
      assigned: [{ user: 'bm_1_me', tasks: ALL }, { user: 'bm_1_u1', tasks: ALL }, { user: 'bm_1_u2', tasks: ['ADVERTISE', 'ANALYZE'] }],
      partners: [{ id: 'bm_3', name: 'Prisma Educação', permitted_tasks: ['ADVERTISE', 'ANALYZE'] }],
      subscribed_apps: [{ id: 'app_adspilot', name: 'AdsPilot', subscribed_fields: ['feed', 'messages'] }],
      stats: { reach: 182340, engagement: 9120 },
    },
    pg_2: {
      // papel de editor sem análise: serve de caminho de erro para insights e alterações
      tasks: ['CREATE_CONTENT', 'MODERATE', 'MESSAGING'], is_published: true, verification_status: 'not_verified', username: 'clinicavita', link: 'https://facebook.example/clinicavita',
      phone: '+55 21 3555-0101', website: 'https://clinicavita.example', emails: ['agenda@clinicavita.example'],
      about: 'Clínica de dermatologia e estética.', description: '',
      assigned: [{ user: 'bm_2_me', tasks: ['CREATE_CONTENT', 'MODERATE', 'MESSAGING'] }, { user: 'bm_2_u3', tasks: ALL }],
      partners: [], subscribed_apps: [], stats: { reach: 14210, engagement: 612 },
    },
    pg_3: {
      tasks: ALL, is_published: false, verification_status: 'not_verified', username: 'prismaeducacao', link: 'https://facebook.example/prismaeducacao',
      phone: '', website: 'https://prisma.example', emails: [],
      about: 'Cursos on-line de marketing digital.', description: 'Aulas ao vivo toda semana.',
      instagram_business_account: { id: 'ig_3', username: 'prisma.edu' },
      assigned: [{ user: 'bm_3_me', tasks: ALL }, { user: 'bm_3_u4', tasks: ALL }],
      partners: [], subscribed_apps: [], stats: { reach: 98110, engagement: 4033 },
    },
  }
  for (const [id, x] of Object.entries(extra)) {
    const pg = db.get(id)
    if (!pg) continue
    Object.assign(pg, x, { business: { id: bms[id], name: db.get(bms[id])?.name } })
  }
  // posts: campos que a API real devolve
  const postExtra = {
    pg_1_p1: { status_type: 'added_photos', shares: { count: 27 } },
    pg_1_p2: { status_type: 'added_photos', shares: { count: 4 } },
    pg_2_p1: { status_type: 'mobile_status_update', shares: { count: 2 } },
    pg_3_p1: { status_type: 'added_video', shares: { count: 15 } },
  }
  for (const [id, x] of Object.entries(postExtra)) if (db.get(id)) Object.assign(db.get(id), x)
  if (db.get('pg_2') && !db.get('pg_2_p2')) {
    db.add('post', { id: 'pg_2_p2', page_id: 'pg_2', message: 'No blog: 5 cuidados com a pele no verão.', link: 'https://clinicavita.example/blog/pele-verao', status_type: 'shared_story', created_time: ago(100), shares: { count: 3 }, comments: { summary: { total_count: 0 } }, reactions: { summary: { total_count: 17 } } })
  }
  if (db.get('pg_1') && !db.get('pg_1_s1')) {
    db.add('scheduled_post', { id: 'pg_1_s1', page_id: 'pg_1', message: 'Black Friday antecipada: 30% OFF em toda a loja. Só neste fim de semana!', created_time: ago(2), scheduled_publish_time: Math.floor(Date.now() / 1000) + 2 * 86400, comments: { summary: { total_count: 0 } }, reactions: { summary: { total_count: 0 } } })
  }
}

export function register(on, GraphError) {
  const need = (params, key) => { if (params[key] === undefined || params[key] === null || params[key] === '') throw new GraphError(`(#100) O parâmetro ${key} é obrigatório`, 100) }
  const arr = (v) => {
    if (Array.isArray(v)) return v
    const s = String(v ?? '').trim()
    if (s.startsWith('[')) { try { return JSON.parse(s) } catch { /* segue como texto */ } }
    return s.split(',').map((x) => x.trim()).filter(Boolean)
  }
  const bool = (v) => v === true || v === 'true' || v === 1 || v === '1'
  const can = (node, task, what) => { if (!(node.tasks || []).includes(task)) throw new GraphError(`(#200) Sua função nesta Página não permite ${what}`, 200) }

  // ----- Página -----
  const EDITABLE = ['about', 'description', 'website', 'phone', 'emails', 'is_published']
  on('page', 'POST', '', ({ node, params }) => {
    const keys = Object.keys(params)
    const bad = keys.filter((k) => !EDITABLE.includes(k))
    if (bad.length) throw new GraphError(`(#100) Campo não atualizável: ${bad.join(', ')}`, 100)
    if (!keys.length) throw new GraphError('(#100) Nenhum campo para atualizar', 100)
    can(node, 'MANAGE', 'alterar as informações')
    if ('about' in params && String(params.about).length > 255) throw new GraphError('(#100) about passa de 255 caracteres', 100)
    if ('website' in params && !/^https?:\/\/[^\s@]+\.[^\s]+$/.test(String(params.website))) throw new GraphError('(#100) website inválido', 100)
    if ('phone' in params && !/^\+?[\d\s().-]{8,20}$/.test(String(params.phone))) throw new GraphError('(#100) phone inválido', 100)
    if ('emails' in params) {
      const list = arr(params.emails)
      if (!list.length || list.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) throw new GraphError('(#100) emails inválido', 100)
      node.emails = list
    }
    for (const k of ['about', 'description', 'website', 'phone']) if (k in params) node[k] = String(params[k])
    if ('is_published' in params) node.is_published = bool(params.is_published)
    return { success: true }
  })

  const sortDesc = (list) => list.sort((a, b) => String(b.created_time).localeCompare(String(a.created_time)))
  on('page', 'GET', 'published_posts', ({ db, node }) => ({ data: sortDesc(db.all('post', (p) => p.page_id === node.id)).map((p) => shape(db, p)) }))
  on('page', 'GET', 'scheduled_posts', ({ db, node }) => ({ data: db.all('scheduled_post', (p) => p.page_id === node.id).map((p) => shape(db, p)) }))

  on('page', 'GET', 'assigned_users', ({ db, node, params }) => {
    need(params, 'business')
    if (params.business !== node.business?.id) throw new GraphError('(#200) Este BM não é o dono da Página', 200)
    return { data: (node.assigned || []).map((a) => ({ id: a.user, name: db.get(a.user)?.name || a.user, tasks: a.tasks })) }
  })
  on('page', 'POST', 'assigned_users', ({ db, node, params }) => {
    need(params, 'user'); need(params, 'tasks')
    const u = db.get(params.user)
    if (!u || u.type !== 'business_user' || u.business_id !== node.business?.id) throw new GraphError(`(#100) O usuário ${params.user} não pertence ao BM dono desta Página`, 100)
    const tasks = arr(params.tasks)
    if (!tasks.length || tasks.some((t) => !ALL.includes(t))) throw new GraphError('(#100) tasks inválido', 100)
    node.assigned = [...(node.assigned || []).filter((a) => a.user !== u.id), { user: u.id, tasks }]
    return { success: true }
  })
  on('page', 'DELETE', 'assigned_users', ({ node, params }) => {
    need(params, 'user')
    if (!(node.assigned || []).some((a) => a.user === params.user)) throw new GraphError(`(#100) O usuário ${params.user} não tem acesso a esta Página`, 100)
    node.assigned = node.assigned.filter((a) => a.user !== params.user)
    return { success: true }
  })

  on('page', 'GET', 'agencies', ({ node }) => ({ data: node.partners || [] }))
  on('page', 'POST', 'agencies', ({ db, node, params }) => {
    need(params, 'business'); need(params, 'permitted_tasks')
    can(node, 'MANAGE', 'compartilhar com parceiros')
    const bm = db.get(params.business)
    if (!bm || bm.type !== 'business') throw new GraphError(`(#100) BM ${params.business} não encontrado`, 100)
    if (bm.id === node.business?.id) throw new GraphError('(#100) Este BM já é o dono da Página', 100)
    const tasks = arr(params.permitted_tasks)
    if (!tasks.length || tasks.some((t) => !ALL.includes(t))) throw new GraphError('(#100) permitted_tasks inválido', 100)
    node.partners = [...(node.partners || []).filter((p) => p.id !== bm.id), { id: bm.id, name: bm.name, permitted_tasks: tasks }]
    return { success: true }
  })
  on('page', 'DELETE', 'agencies', ({ node, params }) => {
    need(params, 'business')
    can(node, 'MANAGE', 'remover parceiros')
    if (!(node.partners || []).some((p) => p.id === params.business)) throw new GraphError(`(#100) O BM ${params.business} não é parceiro desta Página`, 100)
    node.partners = node.partners.filter((p) => p.id !== params.business)
    return { success: true }
  })

  on('page', 'GET', 'subscribed_apps', ({ node }) => ({ data: node.subscribed_apps || [] }))
  on('page', 'POST', 'subscribed_apps', ({ node, params }) => {
    need(params, 'subscribed_fields')
    can(node, 'MODERATE', 'assinar webhooks')
    const fields = arr(params.subscribed_fields)
    const bad = fields.filter((f) => !WEBHOOK_FIELDS.includes(f))
    if (bad.length) throw new GraphError(`(#100) subscribed_fields inválido: ${bad.join(', ')}`, 100)
    node.subscribed_apps = [{ id: 'app_adspilot', name: 'AdsPilot', subscribed_fields: fields }]
    return { success: true }
  })
  on('page', 'DELETE', 'subscribed_apps', ({ node }) => {
    can(node, 'MODERATE', 'cancelar webhooks')
    node.subscribed_apps = []
    return { success: true }
  })

  const METRICS = { page_total_media_view_unique: 'reach', page_post_engagements: 'engagement' }
  on('page', 'GET', 'insights', ({ node, params }) => {
    need(params, 'metric')
    can(node, 'ANALYZE', 'ver insights')
    const names = arr(params.metric)
    const bad = names.filter((n) => !METRICS[n])
    if (bad.length) throw new GraphError(`(#100) A métrica ${bad[0]} não existe ou foi descontinuada`, 100)
    const period = params.period || 'day'
    const end = new Date(); end.setHours(0, 0, 0, 0)
    return { data: names.map((n) => ({ name: n, period, title: n, values: [{ value: node.stats?.[METRICS[n]] ?? 0, end_time: end.toISOString() }], id: `${node.id}/insights/${n}/${period}` })) }
  })

  // ----- posts -----
  function shape(db, p) {
    const page = db.get(p.page_id)
    const scheduled = p.type === 'scheduled_post'
    const top = db.all('comment', (c) => c.post_id === p.id && !c.parent_id).length
    return {
      id: p.id, message: p.message || '', created_time: p.created_time, link: p.link,
      scheduled_publish_time: scheduled ? p.scheduled_publish_time : undefined,
      is_published: !scheduled, is_hidden: !!p.is_hidden,
      status_type: p.status_type || (p.link ? 'shared_story' : 'mobile_status_update'),
      permalink_url: `https://facebook.example/${page?.username || p.page_id}/posts/${p.id}`,
      shares: { count: p.shares?.count || 0 },
      reactions: { summary: { total_count: p.reactions?.summary?.total_count || 0 } },
      comments: { summary: { total_count: Math.max(top, p.comments?.summary?.total_count || 0) } },
      from: page ? { id: page.id, name: page.name } : undefined,
    }
  }
  const bumpComments = (node, n) => { node.comments = { summary: { total_count: Number(node.comments?.summary?.total_count || 0) + n } } }
  const checkWindow = (secs) => {
    const t = Number(secs) * 1000
    if (!Number.isFinite(t)) throw new GraphError('(#100) scheduled_publish_time inválido', 100)
    const diff = t - Date.now()
    if (diff < 10 * 60e3 || diff > 30 * 864e5) throw new GraphError('(#100) O horário agendado precisa estar entre 10 minutos e 30 dias a partir de agora', 100)
  }

  for (const type of ['post', 'scheduled_post']) on(type, 'GET', '', ({ db, node }) => shape(db, node))

  on('post', 'POST', '', ({ node, params }) => {
    const bad = Object.keys(params).filter((k) => !['message', 'is_hidden'].includes(k))
    if (bad.length) throw new GraphError(`(#100) Campo não atualizável em post publicado: ${bad.join(', ')}`, 100)
    if ('message' in params) {
      if (!String(params.message).trim()) throw new GraphError('(#100) message não pode ficar vazio', 100)
      node.message = String(params.message)
    }
    if ('is_hidden' in params) node.is_hidden = bool(params.is_hidden)
    return { success: true }
  })
  on('scheduled_post', 'POST', '', ({ db, node, params }) => {
    const bad = Object.keys(params).filter((k) => !['message', 'scheduled_publish_time', 'is_published'].includes(k))
    if (bad.length) throw new GraphError(`(#100) Campo não atualizável em post agendado: ${bad.join(', ')}`, 100)
    if ('message' in params) {
      if (!String(params.message).trim()) throw new GraphError('(#100) message não pode ficar vazio', 100)
      node.message = String(params.message)
    }
    if ('scheduled_publish_time' in params) { checkWindow(params.scheduled_publish_time); node.scheduled_publish_time = Number(params.scheduled_publish_time) }
    if ('is_published' in params && bool(params.is_published)) {
      // publicar agora: o mesmo ID passa a ser post publicado
      const { type, scheduled_publish_time, ...rest } = node // eslint-disable-line no-unused-vars
      db.remove(node.id)
      db.add('post', { ...rest, created_time: new Date().toISOString() })
    }
    return { success: true }
  })

  on('post', 'POST', 'comments', ({ db, node, params }) => {
    if (!params.message && !params.attachment_url) throw new GraphError('(#100) O comentário precisa de message ou attachment_url', 100)
    const page = db.get(node.page_id)
    const c = db.add('comment', { id: db.nextId('cm'), post_id: node.id, message: params.message || '', from: { id: page?.id, name: page?.name }, created_time: new Date().toISOString() })
    bumpComments(node, 1)
    return { id: c.id }
  })
  on('scheduled_post', 'POST', 'comments', () => { throw new GraphError('(#100) O post ainda não foi publicado: não aceita comentários', 100) })
  on('scheduled_post', 'GET', 'comments', () => ({ data: [] }))

  on('post', 'DELETE', '', ({ db, node }) => {
    for (const c of db.all('comment', (x) => x.post_id === node.id)) db.remove(c.id)
    db.remove(node.id)
    return { success: true }
  })
}
