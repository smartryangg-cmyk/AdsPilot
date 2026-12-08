// Modo demonstração: contas de anúncio (pessoas, parceiros, limite de gasto, campanhas).
const TASKS = ['MANAGE', 'ADVERTISE', 'ANALYZE', 'DRAFT']

export function extend(db) {
  // o próprio usuário dentro de cada BM
  for (const bm of db.all('business')) {
    if (!db.get(`${bm.id}_me`)) db.add('business_user', { id: `${bm.id}_me`, business_id: bm.id, name: 'Conta demonstração', email: 'demo@adspilot.example', role: 'ADMIN', is_me: true })
  }
  const extra = {
    act_1001: { created_time: '2022-06-01T13:00:00+0000', business_country_code: 'BR', owner: '100000000000001', min_daily_budget: 529, people: ['bm_1_me', 'bm_1_u1', 'bm_1_u2'], partners: [{ id: 'bm_3', name: 'Prisma Educação', permitted_tasks: ['ADVERTISE', 'ANALYZE'] }] },
    act_1002: { created_time: '2023-01-12T09:30:00+0000', business_country_code: 'BR', owner: '100000000000001', min_daily_budget: 529, is_prepay_account: true, people: ['bm_1_me', 'bm_1_u1'], partners: [] },
    act_1003: { created_time: '2024-11-20T18:10:00+0000', business_country_code: 'BR', owner: '100000000000777', min_daily_budget: 529, people: ['bm_2_me', 'bm_2_u3'], partners: [{ id: 'bm_1', name: 'Aurora Comércio', permitted_tasks: ['ANALYZE'] }] },
    act_1004: { created_time: '2023-03-03T11:00:00+0000', business_country_code: 'BR', owner: '100000000000888', min_daily_budget: 529, people: ['bm_3_me', 'bm_3_u4', 'bm_3_u2'], partners: [] },
    act_1005: { created_time: '2023-09-14T15:45:00+0000', business_country_code: 'US', owner: '100000000000888', min_daily_budget: 100, people: ['bm_3_me', 'bm_3_u4'], partners: [] },
  }
  for (const [id, x] of Object.entries(extra)) {
    const acc = db.get(id)
    if (!acc) continue
    const { people, ...rest } = x
    Object.assign(acc, { is_personal: 0, is_prepay_account: false, timezone_offset_hours_utc: acc.currency === 'USD' ? -5 : -3, ...rest })
    acc.assigned = people.map((uid, i) => ({ user: uid, tasks: i === 0 || db.get(uid)?.role === 'ADMIN' ? TASKS : ['ADVERTISE', 'ANALYZE'] }))
    acc.user_tasks = TASKS
  }
}

export function register(on, GraphError) {
  const need = (params, key) => { if (params[key] === undefined || params[key] === null || params[key] === '') throw new GraphError(`(#100) O parâmetro ${key} é obrigatório`, 100) }
  const tasksOf = (v) => (Array.isArray(v) ? v : String(v || '').replace(/[[\]"]/g, '').split(',').map((s) => s.trim()).filter(Boolean))

  on('user', 'GET', 'business_users', ({ db }) => ({
    data: db.all('business_user', (u) => u.is_me).map((u) => ({ id: u.id, name: u.name, role: u.role, business: { id: u.business_id, name: db.get(u.business_id)?.name } })),
  }))

  on('adaccount', 'GET', 'assigned_users', ({ db, node, params }) => {
    if (!node.business) throw new GraphError('(#100) Conta pessoal: não há usuários de BM atribuídos', 100)
    if (params.business && params.business !== node.business.id) throw new GraphError('(#200) Este BM não é o dono da conta', 200)
    return { data: (node.assigned || []).map((a) => ({ id: a.user, name: db.get(a.user)?.name || a.user, tasks: a.tasks })) }
  })
  on('adaccount', 'POST', 'assigned_users', ({ db, node, params }) => {
    need(params, 'user'); need(params, 'tasks')
    const u = db.get(params.user)
    if (!u || u.type !== 'business_user' || u.business_id !== node.business?.id) throw new GraphError(`(#100) O usuário ${params.user} não pertence ao BM dono desta conta`, 100)
    const tasks = tasksOf(params.tasks)
    if (!tasks.length || tasks.some((t) => !TASKS.includes(t))) throw new GraphError('(#100) tasks inválido', 100)
    node.assigned = [...(node.assigned || []).filter((a) => a.user !== u.id), { user: u.id, tasks }]
    return { success: true }
  })
  on('adaccount', 'DELETE', 'assigned_users', ({ node, params }) => {
    need(params, 'user')
    if (!(node.assigned || []).some((a) => a.user === params.user)) throw new GraphError(`(#100) O usuário ${params.user} não tem acesso a esta conta`, 100)
    node.assigned = node.assigned.filter((a) => a.user !== params.user)
    return { success: true }
  })

  on('adaccount', 'GET', 'agencies', ({ node }) => ({ data: node.partners || [] }))
  on('adaccount', 'POST', 'agencies', ({ db, node, params }) => {
    need(params, 'business'); need(params, 'permitted_tasks')
    const bm = db.get(params.business)
    if (!bm || bm.type !== 'business') throw new GraphError(`(#100) BM ${params.business} não encontrado`, 100)
    if (bm.id === node.business?.id) throw new GraphError('(#100) Este BM já é o dono da conta', 100)
    node.partners = [...(node.partners || []).filter((p) => p.id !== bm.id), { id: bm.id, name: bm.name, permitted_tasks: tasksOf(params.permitted_tasks) }]
    return { success: true }
  })
  on('adaccount', 'DELETE', 'agencies', ({ node, params }) => {
    need(params, 'business')
    if (!(node.partners || []).some((p) => p.id === params.business)) throw new GraphError(`(#100) O BM ${params.business} não é parceiro desta conta`, 100)
    node.partners = node.partners.filter((p) => p.id !== params.business)
    return { success: true }
  })

  on('adaccount', 'POST', '', ({ node, params }) => {
    const money = 'spend_cap' in params || 'spend_cap_action' in params
    if (money && node.account_status === 2) throw new GraphError('(#200) Conta desativada: não é possível alterar o limite de gasto', 200)
    if ('name' in params) {
      if (!String(params.name).trim()) throw new GraphError('(#100) O nome não pode ficar vazio', 100)
      node.name = String(params.name).trim()
    }
    if (params.spend_cap_action === 'reset') node.amount_spent = '0'
    else if (params.spend_cap_action === 'delete') node.spend_cap = ''
    else if ('spend_cap' in params) {
      const v = Number(params.spend_cap)
      if (Number.isNaN(v) || v < 0) throw new GraphError('(#100) spend_cap inválido', 100)
      // a API recebe em unidade da moeda e devolve em centavos
      node.spend_cap = v === 0 ? '' : String(Math.round(v * 100))
    }
    return { success: true }
  })

  on('adaccount', 'POST', 'campaigns', ({ db, node, params }) => {
    need(params, 'name'); need(params, 'objective'); need(params, 'special_ad_categories')
    if (node.account_status === 2) throw new GraphError('(#200) Conta desativada: não é possível criar campanhas', 200)
    if (node.account_status === 3) throw new GraphError('(#200) Conta com pagamento pendente: regularize antes de criar campanhas', 200)
    const c = db.add('campaign', { id: db.nextId('c'), account_id: node.id, name: params.name, objective: params.objective, status: params.status || 'PAUSED', effective_status: params.status || 'PAUSED', daily_budget: params.daily_budget ? String(params.daily_budget) : undefined, created_time: new Date().toISOString() })
    return { id: c.id }
  })
}
