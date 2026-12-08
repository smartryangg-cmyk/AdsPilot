// Rotas básicas do modo demonstração (leituras e ações usadas pelas telas iniciais).
export function register(on, GraphError) {
  const list = (data) => ({ data })

  on('user', 'GET', 'adaccounts', ({ db }) => list(db.all('adaccount')))
  on('user', 'GET', 'businesses', ({ db }) => list(db.all('business', (b) => !b.left))) // `left`: você saiu do BM
  on('user', 'GET', 'accounts', ({ db }) => list(db.all('page')))

  on('adaccount', 'GET', 'campaigns', ({ db, node }) => list(db.all('campaign', (c) => c.account_id === node.id)))
  on('adaccount', 'GET', 'adsets', ({ db, node }) => {
    const camps = new Set(db.all('campaign', (c) => c.account_id === node.id).map((c) => c.id))
    return list(db.all('adset', (a) => camps.has(a.campaign_id)))
  })
  on('adaccount', 'GET', 'adspixels', ({ db, node }) =>
    list(db.all('pixel', (p) => (p.shared_accounts || [p.account_id]).includes(node.id))))
  on('campaign', 'GET', 'adsets', ({ db, node }) => list(db.all('adset', (a) => a.campaign_id === node.id)))
  on('adset', 'GET', 'ads', ({ db, node }) => list(db.all('ad', (a) => a.adset_id === node.id)))

  // ligar/pausar e orçamento: effective_status acompanha status
  const update = ({ node, params }) => {
    Object.assign(node, params)
    if (params.status) node.effective_status = params.status
    if (params.daily_budget !== undefined) node.daily_budget = String(params.daily_budget)
    return { success: true }
  }
  for (const t of ['campaign', 'adset', 'ad']) on(t, 'POST', '', update)

  on('pixel', 'GET', 'stats', ({ node }) => list(node.stats || []))

  on('business', 'GET', 'business_users', ({ db, node }) => list(db.all('business_user', (u) => u.business_id === node.id)))

  on('page', 'GET', 'posts', ({ db, node }) => list(db.all('post', (p) => p.page_id === node.id)))
  on('page', 'POST', 'feed', ({ db, node, params }) => {
    if (!params.message && !params.link) throw new GraphError('(#100) O post precisa de mensagem ou link', 100)
    const scheduled = params.published === false || params.published === 'false'
    if (scheduled) {
      const at = Number(params.scheduled_publish_time) * 1000
      const now = Date.now()
      if (!at || at < now + 10 * 60e3 - 5e3 || at > now + 30 * 864e5 + 5e3) throw new GraphError('(#100) O horário agendado precisa estar entre 10 minutos e 30 dias no futuro', 100)
    }
    const post = db.add(scheduled ? 'scheduled_post' : 'post', {
      id: `${node.id}_${Date.now()}${Math.floor(Math.random() * 1000)}`, page_id: node.id, message: params.message || '', link: params.link,
      created_time: new Date().toISOString(), scheduled_publish_time: params.scheduled_publish_time,
      comments: { summary: { total_count: 0 } }, reactions: { summary: { total_count: 0 } },
    })
    return { id: post.id }
  })
  on('post', 'GET', 'comments', ({ db, node }) => list(db.all('comment', (c) => c.post_id === node.id && !c.parent_id)))
  on('comment', 'POST', 'comments', ({ db, node, params }) => {
    const page = db.get(db.get(node.post_id)?.page_id)
    const reply = db.add('comment', { id: db.nextId('cm'), post_id: node.post_id, parent_id: node.id, message: params.message, from: { id: page?.id, name: page?.name }, created_time: new Date().toISOString() })
    node.comment_count = (node.comment_count || 0) + 1
    return { id: reply.id }
  })
  on('comment', 'GET', 'comments', ({ db, node }) => list(db.all('comment', (c) => c.parent_id === node.id)))
  on('page', 'GET', 'conversations', ({ db, node }) => list(db.all('conversation', (c) => c.page_id === node.id)))
  on('conversation', 'GET', 'messages', ({ db, node }) => list(db.all('message', (m) => m.conversation_id === node.id)))
  on('page', 'POST', 'messages', ({ db, node, params }) => {
    const conv = db.all('conversation', (c) => c.page_id === node.id && c.participants?.data?.some((p) => p.id === params.recipient?.id))[0]
    if (!conv) throw new GraphError('(#100) Destinatário não encontrado', 100)
    const m = db.add('message', { id: db.nextId('m'), conversation_id: conv.id, message: params.message?.text, from: { id: node.id, name: node.name }, created_time: new Date().toISOString() })
    conv.snippet = params.message?.text
    conv.updated_time = m.created_time
    conv.unread_count = 0
    return { recipient_id: params.recipient.id, message_id: m.id }
  })
}
