// Modo demonstração: Business Managers (pessoas, convites, usuários do sistema, ativos do BM).
// Arestas do tipo `business` e nós business_user / pending_user / system_user / business_asset_group.
// Convenções compartilhadas com outros módulos: conta de anúncio tem `business` e `partners` (ads.js),
// pixel tem `owner_business` (pixel.js), Página tem `business`.
const AD_TASKS = ['MANAGE', 'ADVERTISE', 'ANALYZE', 'DRAFT']
const ROLES = ['ADMIN', 'EMPLOYEE', 'FINANCE_EDITOR', 'FINANCE_ANALYST', 'ADS_RIGHTS_REVIEWER', 'DEVELOPER']
const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'MXN', 'COP', 'CLP', 'PEN']
const TZ = { 25: 'America/Sao_Paulo', 224: 'America/Fortaleza', 249: 'America/Manaus', 273: 'America/Recife', 1: 'America/Los_Angeles', 6: 'America/Chicago', 7: 'America/New_York', 58: 'Europe/London', 110: 'Europe/Lisbon', 474: 'UTC' }
const PX_TASKS = ['EDIT', 'ANALYZE', 'ADVERTISE', 'UPLOAD']
const days = (n) => new Date(Date.now() + n * 864e5).toISOString()

const EXTRA = {
  bm_1: { vertical: 'RETAIL', timezone_id: 25, two_factor_type: 'admin_required', link: 'https://business.facebook.com/settings/?business_id=bm_1', has_app: true, adaccount_limit: 5, client_page_ids: [], pending: [] },
  bm_2: { vertical: 'HEALTH', timezone_id: 25, two_factor_type: 'none', link: 'https://business.facebook.com/settings/?business_id=bm_2', has_app: false, adaccount_limit: 1, client_page_ids: [], pending: [] },
  bm_3: { vertical: 'EDUCATION', timezone_id: 25, two_factor_type: 'all_required', link: 'https://business.facebook.com/settings/?business_id=bm_3', has_app: true, adaccount_limit: 3, client_page_ids: ['pg_1'], pending: [{ kind: 'client_account', asset: 'act_1003', tasks: ['ANALYZE'], at: '2026-11-30T12:00:00+0000' }] },
}
const PAGE_OWNER = { pg_1: 'bm_1', pg_2: 'bm_2', pg_3: 'bm_3' }

export function extend(db) {
  for (const bm of db.all('business')) {
    Object.assign(bm, structuredClone(EXTRA[bm.id] || { client_page_ids: [], pending: [], adaccount_limit: 5 }))
    if (!db.get(`${bm.id}_me`)) db.add('business_user', { id: `${bm.id}_me`, business_id: bm.id, name: 'Conta demonstração', email: 'demo@adspilot.example', role: 'ADMIN', is_me: true })
  }
  for (const [pid, bid] of Object.entries(PAGE_OWNER)) {
    const p = db.get(pid); const b = db.get(bid)
    if (p && b && !p.business) p.business = { id: b.id, name: b.name }
  }
  const invites = [
    ['bm_1', 'ana.costa@aurora.example', 'EMPLOYEE', -2],
    ['bm_3', 'financeiro@prisma.example', 'FINANCE_EDITOR', -6],
    ['bm_3', 'suporte@agencia.example', 'EMPLOYEE', -1],
  ]
  invites.forEach(([b, email, role, ago], i) => db.add('pending_user', { id: `pu_${i + 1}`, business_id: b, email, role, status: 'PENDING', created_time: days(ago), expiration_time: days(ago + 30) }))
  db.add('system_user', { id: 'su_1', business_id: 'bm_1', name: 'Integração CRM', role: 'ADMIN', created_time: '2024-02-01T10:00:00+0000' })
  db.add('system_user', { id: 'su_2', business_id: 'bm_3', name: 'Relatórios BI', role: 'EMPLOYEE', created_time: '2024-08-19T10:00:00+0000' })
  db.add('business_asset_group', { id: 'ag_1', business_id: 'bm_1', name: 'Aurora — Loja online', adaccounts: ['act_1001', 'act_1002'], pages: ['pg_1'] })
}

export function register(on, GraphError) {
  const need = (params, key) => { if (params[key] === undefined || params[key] === null || params[key] === '') throw new GraphError(`(#100) O parâmetro ${key} é obrigatório`, 100) }
  const arr = (v) => {
    if (Array.isArray(v)) return v
    if (typeof v === 'string' && v.trim().startsWith('[')) { try { return JSON.parse(v) } catch { throw new GraphError('(#100) JSON inválido', 100) } }
    return String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  }
  const list = (data) => ({ data, summary: { total_count: data.length } })
  const admin = (db, bm) => {
    const me = db.get(`${bm.id}_me`)
    if (!me || me.role !== 'ADMIN') throw new GraphError('(#200) É preciso ser administrador do BM para esta ação', 200)
  }
  const accId = (v) => { const s = String(v || '').trim(); return s.startsWith('act_') ? s : `act_${s}` }
  const brief = (a) => ({ id: a.id, account_id: a.account_id, name: a.name, account_status: a.account_status, currency: a.currency })
  const adminsOf = (db, bmId) => db.all('business_user', (u) => u.business_id === bmId && u.role === 'ADMIN')

  // dados do BM
  on('business', 'POST', '', ({ db, node, params }) => {
    admin(db, node)
    if ('name' in params) {
      const name = String(params.name || '').trim()
      if (!name) throw new GraphError('(#100) O nome do BM não pode ficar vazio', 100)
      if (name.length > 100) throw new GraphError('(#100) Nome muito longo', 100)
      node.name = name
      for (const a of db.all('adaccount', (x) => x.business?.id === node.id)) a.business.name = name
    }
    for (const k of ['vertical', 'primary_page', 'timezone_id']) if (k in params) node[k] = params[k]
    return { success: true }
  })

  // pessoas: convite, convites pendentes, papel, remoção
  on('business', 'POST', 'business_users', ({ db, node, params }) => {
    need(params, 'email'); admin(db, node)
    const email = String(params.email).trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new GraphError(`(#100) E-mail inválido: ${params.email}`, 100)
    const role = params.role || 'EMPLOYEE'
    if (!ROLES.includes(role)) throw new GraphError(`(#100) Papel inválido: ${role}`, 100)
    if (db.all('business_user', (u) => u.business_id === node.id && u.email?.toLowerCase() === email).length) throw new GraphError(`(#100) ${email} já faz parte deste BM`, 100)
    if (db.all('pending_user', (u) => u.business_id === node.id && u.email === email).length) throw new GraphError(`(#100) Já existe convite pendente para ${email}`, 100)
    const p = db.add('pending_user', { id: db.nextId('pu'), business_id: node.id, email, role, status: 'PENDING', created_time: days(0), expiration_time: days(30) })
    return { id: p.id }
  })
  on('business', 'GET', 'pending_users', ({ db, node }) => list(db.all('pending_user', (u) => u.business_id === node.id)))
  on('pending_user', 'DELETE', '', ({ db, node }) => {
    admin(db, db.get(node.business_id))
    db.remove(node.id)
    return { success: true }
  })
  on('business_user', 'POST', '', ({ db, node, params }) => {
    need(params, 'role'); admin(db, db.get(node.business_id))
    if (!ROLES.includes(params.role)) throw new GraphError(`(#100) Papel inválido: ${params.role}`, 100)
    if (node.role === 'ADMIN' && params.role !== 'ADMIN' && adminsOf(db, node.business_id).length < 2) throw new GraphError('(#100) O BM precisa de ao menos um administrador', 100)
    node.role = params.role
    return { success: true }
  })
  on('business_user', 'DELETE', '', ({ db, node }) => {
    if (!node.is_me) admin(db, db.get(node.business_id))
    if (node.role === 'ADMIN' && adminsOf(db, node.business_id).length < 2) throw new GraphError('(#100) O BM precisa de ao menos um administrador', 100)
    if (node.is_me) db.get(node.business_id).left = true // some de me/businesses
    for (const t of ['adaccount', 'pixel', 'page']) for (const a of db.all(t, (x) => (x.assigned || []).some((y) => y.user === node.id))) a.assigned = a.assigned.filter((y) => y.user !== node.id)
    db.remove(node.id)
    return { success: true }
  })

  // usuários do sistema
  on('business', 'GET', 'system_users', ({ db, node }) => list(db.all('system_user', (u) => u.business_id === node.id)))
  on('business', 'POST', 'system_users', ({ db, node, params }) => {
    need(params, 'name'); admin(db, node)
    if (!node.has_app) throw new GraphError('Para criar um usuário do sistema, um aplicativo precisa fazer parte deste BM', 104001)
    const role = params.role || 'EMPLOYEE'
    if (!ROLES.includes(role)) throw new GraphError(`(#100) Papel inválido: ${role}`, 100)
    const mine = db.all('system_user', (u) => u.business_id === node.id)
    if (role === 'ADMIN' && mine.filter((u) => u.role === 'ADMIN').length >= 1) throw new GraphError('Limite de usuários do sistema administradores atingido', 3965)
    if (mine.length >= 10) throw new GraphError('Limite de usuários do sistema atingido', 3949)
    const u = db.add('system_user', { id: db.nextId('su'), business_id: node.id, name: String(params.name).trim(), role, created_time: days(0) })
    return { id: u.id }
  })

  // contas de anúncio
  on('business', 'GET', 'owned_ad_accounts', ({ db, node }) => list(db.all('adaccount', (a) => a.business?.id === node.id).map(brief)))
  on('business', 'GET', 'client_ad_accounts', ({ db, node }) => list(db.all('adaccount', (a) => (a.partners || []).some((p) => p.id === node.id))
    .map((a) => ({ ...brief(a), permitted_tasks: a.partners.find((p) => p.id === node.id).permitted_tasks, business: a.business }))))
  const pendingOf = (db, node, kind) => list((node.pending || []).filter((p) => p.kind === kind).map((p) => {
    const a = db.get(p.asset)
    return { id: `${node.id}_${p.asset}`, created_time: p.at, ad_account: a?.type === 'adaccount' ? { id: a.id, name: a.name } : undefined, page: a?.type === 'page' ? { id: a.id, name: a.name } : undefined, permitted_tasks: p.tasks }
  }))
  on('business', 'GET', 'pending_client_ad_accounts', ({ db, node }) => pendingOf(db, node, 'client_account'))
  on('business', 'GET', 'pending_owned_ad_accounts', ({ db, node }) => pendingOf(db, node, 'owned_account'))
  on('business', 'GET', 'pending_client_pages', ({ db, node }) => pendingOf(db, node, 'client_page'))
  on('business', 'GET', 'pending_owned_pages', ({ db, node }) => pendingOf(db, node, 'owned_page'))
  const addPending = (node, kind, asset, tasks) => {
    if ((node.pending || []).some((p) => p.asset === asset)) throw new GraphError(`(#100) Já existe solicitação pendente para ${asset}`, 100)
    node.pending = [...(node.pending || []), { kind, asset, tasks, at: days(0) }]
  }

  on('business', 'POST', 'owned_ad_accounts', ({ db, node, params }) => {
    need(params, 'adaccount_id'); admin(db, node)
    const acc = db.get(accId(params.adaccount_id))
    if (!acc || acc.type !== 'adaccount') throw new GraphError(`(#100) Conta ${params.adaccount_id} não encontrada`, 100)
    if (acc.business?.id === node.id) throw new GraphError('(#100) Esta conta já pertence a este BM', 100)
    addPending(node, 'owned_account', acc.id)
    return { access_status: 'PENDING' }
  })
  on('business', 'POST', 'client_ad_accounts', ({ db, node, params }) => {
    need(params, 'adaccount_id'); need(params, 'permitted_tasks'); admin(db, node)
    const acc = db.get(accId(params.adaccount_id))
    if (!acc || acc.type !== 'adaccount') throw new GraphError(`(#100) Conta ${params.adaccount_id} não encontrada`, 100)
    if (acc.business?.id === node.id) throw new GraphError('(#100) Esta conta já pertence a este BM', 100)
    if ((acc.partners || []).some((p) => p.id === node.id)) throw new GraphError('(#100) Este BM já tem acesso à conta', 100)
    const tasks = arr(params.permitted_tasks)
    if (!tasks.length || tasks.some((t) => !AD_TASKS.includes(t))) throw new GraphError('(#100) permitted_tasks inválido', 100)
    addPending(node, 'client_account', acc.id, tasks)
    return { access_status: 'PENDING' }
  })
  on('business', 'DELETE', 'ad_accounts', ({ db, node, params }) => {
    need(params, 'adaccount_id'); admin(db, node)
    const id = accId(params.adaccount_id)
    const pend = (node.pending || []).find((p) => p.asset === id && p.kind.endsWith('_account'))
    if (pend) { node.pending = node.pending.filter((p) => p !== pend); return { success: true } }
    const acc = db.get(id)
    if (acc && (acc.partners || []).some((p) => p.id === node.id)) { acc.partners = acc.partners.filter((p) => p.id !== node.id); return { success: true } }
    if (acc?.business?.id === node.id) throw new GraphError('(#100) Contas próprias confirmadas não podem ser removidas do BM', 100)
    throw new GraphError(`(#100) A conta ${id} não está ligada a este BM`, 100)
  })
  on('business', 'POST', 'adaccount', ({ db, node, params }) => {
    for (const k of ['name', 'currency', 'timezone_id', 'end_advertiser', 'media_agency', 'partner']) need(params, k)
    admin(db, node)
    if (!CURRENCIES.includes(params.currency)) throw new GraphError(`(#100) Moeda inválida: ${params.currency}`, 100)
    if (!TZ[params.timezone_id]) throw new GraphError(`(#100) timezone_id inválido: ${params.timezone_id}`, 100)
    const owned = db.all('adaccount', (a) => a.business?.id === node.id).length
    if (owned >= (node.adaccount_limit ?? 5)) throw new GraphError('Você excedeu o número de contas de anúncio permitidas para este Business Manager no momento', 3979)
    const id = db.nextId('act')
    const acc = db.add('adaccount', {
      id, account_id: id.slice(4), name: String(params.name).trim(), account_status: 1, disable_reason: 0, currency: params.currency,
      timezone_name: TZ[params.timezone_id], amount_spent: '0', balance: '0', spend_cap: '', business: { id: node.id, name: node.name },
      created_time: days(0), is_personal: 0, is_prepay_account: false, user_tasks: AD_TASKS, partners: [], assigned: [{ user: `${node.id}_me`, tasks: AD_TASKS }],
    })
    return { id: acc.id, account_id: acc.account_id, business_id: node.id }
  })
  // BMs parceiros com acesso às contas próprias
  on('business', 'GET', 'agencies', ({ db, node }) => {
    const seen = new Map()
    for (const a of db.all('adaccount', (x) => x.business?.id === node.id)) for (const p of a.partners || []) if (!seen.has(p.id)) seen.set(p.id, { id: p.id, name: db.get(p.id)?.name || p.name })
    return list([...seen.values()])
  })

  // Páginas
  const pageBrief = (p) => ({ id: p.id, name: p.name })
  on('business', 'GET', 'owned_pages', ({ db, node }) => list(db.all('page', (p) => p.business?.id === node.id).map(pageBrief)))
  // parceria de Página: a fonte é `page.partners` (módulo de Páginas); `client_page_ids` cobre o que foi aprovado por aqui
  const clientPages = (db, node) => db.all('page', (p) => (p.partners || []).some((x) => x.id === node.id) || (node.client_page_ids || []).includes(p.id))
  on('business', 'GET', 'client_pages', ({ db, node }) => list(clientPages(db, node).map(pageBrief)))
  on('business', 'POST', 'owned_pages', ({ db, node, params }) => {
    need(params, 'page_id'); admin(db, node)
    const pg = db.get(params.page_id)
    if (!pg || pg.type !== 'page') throw new GraphError(`(#100) Página ${params.page_id} não encontrada`, 100)
    if (pg.business?.id === node.id) throw new GraphError('(#100) Esta Página já pertence a este BM', 100)
    if (!pg.business) { pg.business = { id: node.id, name: node.name }; return { access_status: 'CONFIRMED' } }
    addPending(node, 'owned_page', pg.id)
    return { access_status: 'PENDING' }
  })
  on('business', 'POST', 'client_pages', ({ db, node, params }) => {
    need(params, 'page_id'); need(params, 'permitted_tasks'); admin(db, node)
    const pg = db.get(params.page_id)
    if (!pg || pg.type !== 'page') throw new GraphError(`(#100) Página ${params.page_id} não encontrada`, 100)
    if (pg.business?.id === node.id) throw new GraphError('(#100) Esta Página já pertence a este BM', 100)
    if (clientPages(db, node).some((p) => p.id === pg.id)) throw new GraphError('(#100) Este BM já tem acesso à Página', 100)
    addPending(node, 'client_page', pg.id, arr(params.permitted_tasks))
    return { access_status: 'PENDING' }
  })

  // pixels (o nó pixel é do módulo de pixels; aqui só as arestas do BM)
  const pixelsOf = ({ db, node }) => list(db.all('pixel', (p) => p.owner_business?.id === node.id).map((p) => ({ id: p.id, name: p.name, creation_time: p.creation_time })))
  on('business', 'GET', 'owned_pixels', pixelsOf)
  on('business', 'GET', 'adspixels', pixelsOf)
  on('business', 'POST', 'adspixels', ({ db, node, params }) => {
    need(params, 'name'); admin(db, node)
    const name = String(params.name).trim()
    if (db.all('pixel', (p) => p.owner_business?.id === node.id).length >= 100) throw new GraphError('(#100) Limite de pixels do BM atingido', 100)
    const px = db.add('pixel', {
      id: db.nextId('px'), name, creation_time: days(0), last_fired_time: undefined, is_unavailable: false,
      owner_business: { id: node.id, name: node.name }, shared_accounts: [], assigned: [{ user: `${node.id}_me`, tasks: PX_TASKS }], partner_bms: [],
      enable_automatic_matching: false, automatic_matching_fields: [], stats: [], test_events: [],
    })
    return { id: px.id }
  })

  // grupos de ativos
  on('business', 'GET', 'business_asset_groups', ({ db, node }) => list(db.all('business_asset_group', (g) => g.business_id === node.id).map((g) => ({ id: g.id, name: g.name }))))
  on('business', 'POST', 'business_asset_groups', ({ db, node, params }) => {
    need(params, 'name'); admin(db, node)
    const g = db.add('business_asset_group', { id: db.nextId('ag'), business_id: node.id, name: String(params.name).trim(), adaccounts: [], pages: [] })
    return { id: g.id }
  })
  on('business_asset_group', 'POST', 'contained_adaccounts', ({ db, node, params }) => {
    need(params, 'asset_id')
    const a = db.get(accId(params.asset_id))
    if (!a || a.business?.id !== node.business_id) throw new GraphError('(#100) A conta precisa pertencer ao BM do grupo', 100)
    if (!node.adaccounts.includes(a.id)) node.adaccounts.push(a.id)
    return { success: true }
  })
  on('business_asset_group', 'POST', 'contained_pages', ({ db, node, params }) => {
    need(params, 'asset_id')
    const p = db.get(params.asset_id)
    if (!p || p.business?.id !== node.business_id) throw new GraphError('(#100) A Página precisa pertencer ao BM do grupo', 100)
    if (!node.pages.includes(p.id)) node.pages.push(p.id)
    return { success: true }
  })
}
