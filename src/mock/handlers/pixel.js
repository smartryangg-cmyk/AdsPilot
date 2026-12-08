// Modo demonstração: Pixels (compartilhamento com contas e BMs, pessoas, ajustes, API de Conversões, criação).
// Rotas de tipo `pixel` e `adaccount POST adspixels`. Leituras básicas (adspixels, stats) ficam em base.js.
const PX_TASKS = ['EDIT', 'ANALYZE', 'ADVERTISE', 'UPLOAD'] // verificar em conta real
const AAM_FIELDS = ['em', 'fn', 'ln', 'ph', 'ge', 'zp', 'ct', 'st', 'country', 'db', 'external_id']
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()

export const baseCode = (id) => `<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${id}');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1"
/></noscript>
<!-- End Meta Pixel Code -->`

// buckets de 6 h nos últimos 7 dias (formato de GET /{pixel}/stats?aggregation=event), até o último disparo
function buckets(totals, lastFiredIso) {
  if (!lastFiredIso) return []
  const end = Math.min(Date.now(), new Date(lastFiredIso).getTime())
  const start = Date.now() - 7 * 24 * 3600e3
  const times = []
  for (let t = end - 6 * 3600e3; t >= start; t -= 6 * 3600e3) times.push(t)
  if (!times.length) times.push(end - 3600e3)
  return times.reverse().map((t, i) => ({
    start_time: new Date(t).toISOString(), aggregation: 'event',
    data: totals.filter((e) => e.count > 0).map((e) => {
      const per = Math.floor(e.count / times.length)
      return { value: e.value, count: i === times.length - 1 ? e.count - per * (times.length - 1) : per }
    }).filter((d) => d.count > 0),
  }))
}

const EXTRA = [
  { id: 'px_11', account_id: 'act_1002', name: 'Pixel Aurora — Blog', creation_time: '2025-10-04T14:20:00+0000', bm: 'bm_1', totals: [] },
  { id: 'px_12', account_id: 'act_1004', name: 'Pixel Prisma — Lançamento 2024', creation_time: '2024-02-11T09:00:00+0000', bm: 'bm_3', last: ago(24 * 19), totals: [{ value: 'PageView', count: 940 }, { value: 'Lead', count: 61 }] },
  { id: 'px_13', account_id: 'act_1003', name: 'Pixel Vita — Agendamentos', creation_time: '2025-06-30T16:45:00+0000', bm: 'bm_2', last: ago(3), totals: [{ value: 'PageView', count: 5310 }, { value: 'Schedule', count: 184 }, { value: 'Lead', count: 96 }] },
]
const OWNER = { px_1: 'bm_1', px_3: 'bm_2', px_4: 'bm_3' }

export function extend(db) {
  for (const x of EXTRA) {
    if (db.get(x.id)) continue
    db.add('pixel', { id: x.id, account_id: x.account_id, name: x.name, creation_time: x.creation_time, last_fired_time: x.last, is_unavailable: false, owner_business: { id: x.bm }, stats: buckets(x.totals, x.last) })
  }
  for (const [id, bm] of Object.entries(OWNER)) {
    const p = db.get(id)
    if (p) { p.owner_business = { ...(p.owner_business || {}), id: bm }; p.stats = buckets((p.stats || []).filter((s) => s.value), p.last_fired_time) }
  }
  const setup = {
    px_1: { aam: true, people: [['bm_1_me', PX_TASKS], ['bm_1_u1', PX_TASKS], ['bm_1_u2', ['ANALYZE']]], partners: [{ id: 'bm_3', tasks: ['ANALYZE'] }] },
    px_3: { aam: false, people: [['bm_2_me', PX_TASKS], ['bm_2_u3', PX_TASKS]], partners: [] },
    px_4: { aam: true, people: [['bm_3_me', PX_TASKS], ['bm_3_u4', PX_TASKS]], partners: [] },
    px_11: { aam: false, people: [['bm_1_me', PX_TASKS]], partners: [] },
    // seu usuário só analisa este pixel: edições recebem erro de permissão
    px_12: { aam: false, people: [['bm_3_me', ['ANALYZE']], ['bm_3_u4', PX_TASKS]], partners: [] },
    px_13: { aam: true, people: [['bm_2_me', PX_TASKS]], partners: [{ id: 'bm_1', tasks: ['ADVERTISE', 'ANALYZE'] }] },
  }
  for (const [id, s] of Object.entries(setup)) {
    const p = db.get(id)
    if (!p) continue
    const bm = db.get(p.owner_business?.id)
    const acc = db.get(p.account_id)
    p.owner_business = bm ? { id: bm.id, name: bm.name } : p.owner_business
    p.owner_ad_account = acc ? { id: acc.id, account_id: acc.account_id, name: acc.name } : undefined
    p.shared_accounts ||= [p.account_id]
    p.enable_automatic_matching = s.aam
    p.automatic_matching_fields = s.aam ? ['em', 'ph', 'fn', 'ln', 'external_id'] : []
    p.code = baseCode(p.id)
    p.assigned = s.people.map(([user, tasks]) => ({ user, tasks }))
    p.partner_bms = s.partners.map((x) => ({ id: x.id, name: db.get(x.id)?.name, permitted_tasks: x.tasks }))
    p.test_events = []
  }
}

export function register(on, GraphError) {
  const need = (params, key) => { if (params[key] === undefined || params[key] === null || params[key] === '') throw new GraphError(`(#100) O parâmetro ${key} é obrigatório`, 100) }
  const arr = (v) => {
    if (Array.isArray(v)) return v
    if (typeof v === 'string' && v.trim().startsWith('[')) { try { return JSON.parse(v) } catch { throw new GraphError('(#100) JSON inválido', 100) } }
    return String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  }
  const ownerBm = (node, business) => {
    need({ business }, 'business')
    if (business !== node.owner_business?.id) throw new GraphError(`(#200) O BM ${business} não é o dono deste pixel`, 200)
  }
  // o usuário do token precisa da tarefa EDIT no pixel
  const canEdit = (node) => {
    const bm = node.owner_business?.id
    if (!bm) return
    const me = (node.assigned || []).find((a) => a.user === `${bm}_me`)
    if (!me?.tasks?.includes('EDIT')) throw new GraphError('(#200) Você não tem permissão para editar este pixel', 200)
  }

  // leitura do nó: o campo `code` sempre vem (pixels criados por outros módulos não o gravam)
  on('pixel', 'GET', '', ({ node }) => ({ ...node, code: node.code ?? baseCode(node.id) }))

  on('pixel', 'POST', '', ({ node, params }) => {
    canEdit(node)
    if ('name' in params) {
      if (!String(params.name).trim()) throw new GraphError('(#100) O nome não pode ficar vazio', 100)
      node.name = String(params.name).trim()
    }
    if ('enable_automatic_matching' in params) node.enable_automatic_matching = params.enable_automatic_matching === true || params.enable_automatic_matching === 'true'
    if ('automatic_matching_fields' in params) {
      const f = arr(params.automatic_matching_fields)
      if (f.some((x) => !AAM_FIELDS.includes(x))) throw new GraphError('(#100) automatic_matching_fields inválido', 100)
      node.automatic_matching_fields = f
    }
    return { success: true }
  })

  // contas de anúncio
  on('pixel', 'GET', 'shared_accounts', ({ db, node, params }) => {
    ownerBm(node, params.business)
    return { data: (node.shared_accounts || []).map((id) => db.get(id)).filter(Boolean).map((a) => ({ id: a.id, account_id: a.account_id, name: a.name })) }
  })
  on('pixel', 'POST', 'shared_accounts', ({ db, node, params }) => {
    need(params, 'account_id'); ownerBm(node, params.business); canEdit(node)
    const id = `act_${String(params.account_id).replace(/^act_/, '')}`
    const acc = db.get(id)
    if (!acc || acc.type !== 'adaccount') throw new GraphError(`(#100) A conta ${params.account_id} não existe ou você não tem acesso`, 100)
    const reach = acc.business?.id === params.business || (acc.partners || []).some((p) => p.id === params.business)
    if (!reach) throw new GraphError(`(#200) O BM dono do pixel não tem acesso à conta ${acc.account_id}`, 200)
    node.shared_accounts = [...new Set([...(node.shared_accounts || []), id])]
    return { success: true }
  })
  on('pixel', 'DELETE', 'shared_accounts', ({ node, params }) => {
    need(params, 'account_id'); ownerBm(node, params.business); canEdit(node)
    const id = `act_${String(params.account_id).replace(/^act_/, '')}`
    if (!(node.shared_accounts || []).includes(id)) throw new GraphError(`(#100) O pixel não está compartilhado com a conta ${params.account_id}`, 100)
    if (id === node.account_id) throw new GraphError('(#100) A conta que criou o pixel não pode ser desvinculada', 100)
    node.shared_accounts = node.shared_accounts.filter((x) => x !== id)
    return { success: true }
  })

  // BMs parceiros
  on('pixel', 'GET', 'shared_agencies', ({ node }) => ({ data: (node.partner_bms || []).map((p) => ({ id: p.id, name: p.name })) }))
  on('pixel', 'POST', 'agencies', ({ db, node, params }) => {
    need(params, 'agency_id'); need(params, 'permitted_tasks'); ownerBm(node, params.business); canEdit(node)
    const bm = db.get(params.agency_id)
    if (!bm || bm.type !== 'business') throw new GraphError(`(#100) BM ${params.agency_id} não encontrado`, 100)
    if (bm.id === node.owner_business?.id) throw new GraphError('(#100) Este BM já é o dono do pixel', 100)
    const tasks = arr(params.permitted_tasks)
    if (!tasks.length || tasks.some((t) => !PX_TASKS.includes(t))) throw new GraphError('(#100) permitted_tasks inválido', 100)
    node.partner_bms = [...(node.partner_bms || []).filter((p) => p.id !== bm.id), { id: bm.id, name: bm.name, permitted_tasks: tasks }]
    return { success: true }
  })
  on('pixel', 'DELETE', 'agencies', ({ node, params }) => {
    need(params, 'agency_id'); ownerBm(node, params.business); canEdit(node)
    if (!(node.partner_bms || []).some((p) => p.id === params.agency_id)) throw new GraphError(`(#100) O BM ${params.agency_id} não é parceiro deste pixel`, 100)
    node.partner_bms = node.partner_bms.filter((p) => p.id !== params.agency_id)
    return { success: true }
  })

  // pessoas do BM dono
  on('pixel', 'GET', 'assigned_users', ({ db, node, params }) => {
    ownerBm(node, params.business)
    return { data: (node.assigned || []).map((a) => ({ id: a.user, name: db.get(a.user)?.name || a.user, tasks: a.tasks })) }
  })
  on('pixel', 'POST', 'assigned_users', ({ db, node, params }) => {
    need(params, 'user'); need(params, 'tasks'); ownerBm(node, params.business); canEdit(node)
    const u = db.get(params.user)
    if (!u || u.type !== 'business_user' || u.business_id !== node.owner_business?.id) throw new GraphError(`(#100) O usuário ${params.user} não pertence ao BM dono do pixel`, 100)
    const tasks = arr(params.tasks)
    if (!tasks.length || tasks.some((t) => !PX_TASKS.includes(t))) throw new GraphError('(#100) tasks inválido', 100)
    node.assigned = [...(node.assigned || []).filter((a) => a.user !== u.id), { user: u.id, tasks }]
    return { success: true }
  })
  on('pixel', 'DELETE', 'assigned_users', ({ node, params }) => {
    need(params, 'user'); ownerBm(node, params.business); canEdit(node)
    if (!(node.assigned || []).some((a) => a.user === params.user)) throw new GraphError(`(#100) O usuário ${params.user} não tem acesso a este pixel`, 100)
    node.assigned = node.assigned.filter((a) => a.user !== params.user)
    return { success: true }
  })

  // API de Conversões
  on('pixel', 'POST', 'events', ({ node, params }) => {
    need(params, 'data'); canEdit(node)
    const data = arr(params.data)
    if (!data.length) throw new GraphError('(#100) data deve ter ao menos um evento', 100)
    const now = Date.now() / 1000
    const hex = /^[a-f0-9]{64}$/
    data.forEach((ev, i) => {
      if (!ev.event_name) throw new GraphError(`(#100) data[${i}].event_name é obrigatório`, 100)
      if (!(Number(ev.event_time) > now - 7 * 86400 && Number(ev.event_time) <= now + 60)) throw new GraphError(`(#100) data[${i}].event_time fora da janela de 7 dias`, 100)
      if (!ev.action_source) throw new GraphError(`(#100) data[${i}].action_source é obrigatório`, 100)
      const ud = ev.user_data || {}
      if (!Object.keys(ud).length) throw new GraphError(`(#100) data[${i}].user_data precisa de ao menos um parâmetro`, 100)
      for (const k of ['em', 'ph', 'fn', 'ln', 'external_id']) {
        const vals = ud[k] === undefined ? [] : [].concat(ud[k])
        if (vals.some((v) => !hex.test(String(v)))) throw new GraphError(`(#100) user_data.${k} deve vir com hash SHA-256`, 100)
      }
    })
    node.test_events = [...(node.test_events || []), ...data.map((ev) => ({ ...ev, test_event_code: params.test_event_code || null }))]
    return { events_received: data.length, messages: [], fbtrace_id: `Ademo${Date.now()}` }
  })

  // criar pixel numa conta de anúncio
  on('adaccount', 'POST', 'adspixels', ({ db, node, params }) => {
    need(params, 'name')
    if (node.account_status === 2) throw new GraphError('(#200) Conta desativada: não é possível criar pixel', 200)
    const id = db.nextId('px')
    const bm = node.business
    db.add('pixel', {
      id, name: String(params.name).trim(), account_id: node.id, shared_accounts: [node.id], creation_time: new Date().toISOString(),
      last_fired_time: undefined, is_unavailable: false, owner_business: bm ? { id: bm.id, name: bm.name } : undefined,
      owner_ad_account: { id: node.id, account_id: node.account_id, name: node.name }, enable_automatic_matching: false, automatic_matching_fields: [],
      code: baseCode(id), stats: [], assigned: bm ? [{ user: `${bm.id}_me`, tasks: PX_TASKS }] : [], partner_bms: [], test_events: [],
    })
    return { id }
  })
}
