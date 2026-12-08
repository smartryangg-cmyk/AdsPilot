// Servidor Graph API de mentira, em memória, para o modo demonstração e os testes.
// Os utilitários chamam os MESMOS caminhos da API real; aqui eles são resolvidos
// por tipo de nó + aresta:  on('adaccount', 'POST', 'assigned_users', fn)
import * as base from './seed-base.js'

export class GraphError extends Error {
  constructor(message, code = 100, subcode) {
    super(message)
    this.name = 'GraphError'
    this.code = code
    this.subcode = subcode
  }
}

const routes = new Map() // `${type}|${method}|${edge}` -> fn
export function on(type, method, edge, fn) {
  routes.set(`${type}|${method.toUpperCase()}|${edge}`, fn)
}

function createDb() {
  const nodes = new Map()
  let seq = 9000
  const db = {
    nodes,
    meId: '100000000000001',
    get: (id) => nodes.get(String(id)),
    must(id, type) {
      const n = nodes.get(String(id))
      if (!n || (type && n.type !== type)) throw new GraphError(`Objeto com ID '${id}' não existe ou você não tem permissão`, 100, 33)
      return n
    },
    all: (type, pred) => [...nodes.values()].filter((n) => n.type === type && (!pred || pred(n))),
    add(type, obj) {
      const id = String(obj.id ?? db.nextId(type))
      const node = { ...obj, id, type }
      nodes.set(id, node)
      return node
    },
    remove: (id) => nodes.delete(String(id)),
    nextId: (prefix = 'id') => `${prefix}_${++seq}`,
  }
  return db
}

function seed(db) {
  const c = (v) => structuredClone(v)
  db.add('user', { id: db.meId, name: 'Conta demonstração', email: 'demo@adspilot.example' })
  for (const b of base.businesses) db.add('business', c(b))
  for (const [bm, users] of Object.entries(base.businessUsers))
    for (const u of users) db.add('business_user', { ...c(u), id: `${bm}_${u.id}`, business_id: bm })
  for (const a of base.adAccounts) db.add('adaccount', c(a))
  for (const x of base.campaigns) db.add('campaign', c(x))
  for (const x of base.adsets) db.add('adset', c(x))
  for (const x of base.ads) db.add('ad', c(x))
  for (const p of base.pixels) db.add('pixel', c(p))
  for (const [pid, stats] of Object.entries(base.pixelStats)) if (db.get(pid)) db.get(pid).stats = c(stats)
  for (const p of base.pages) db.add('page', c(p))
  for (const p of base.posts) db.add('post', c(p))
  for (const x of base.comments) db.add('comment', c(x))
  for (const x of base.conversations) db.add('conversation', c(x))
  for (const [cid, msgs] of Object.entries(base.messages))
    for (const m of msgs) db.add('message', { ...c(m), conversation_id: cid })
}

// cada módulo pode trazer src/mock/handlers/<nome>.js com:
//   export function extend(db) {...}   (dados extras)
//   export function register(on, GraphError) {...}   (rotas)
const modules = import.meta.glob('./handlers/*.js', { eager: true })

let db
export function resetMock() {
  db = createDb()
  seed(db)
  routes.clear()
  for (const m of Object.values(modules)) m.register?.(on, GraphError)
  for (const m of Object.values(modules)) m.extend?.(db)
  return db
}
export const getDb = () => db || resetMock()

export const mockConfig = { latency: 120 }

export async function mockGraph(method, path, params = {}) {
  const d = getDb()
  if (mockConfig.latency) await new Promise((r) => setTimeout(r, mockConfig.latency))
  const seg = String(path).replace(/^\/+|\/+$/g, '').split('/')
  const id = seg[0] === 'me' ? d.meId : seg[0]
  const edge = seg.slice(1).join('/')
  const node = d.get(id)
  if (!node) throw new GraphError(`Objeto com ID '${id}' não existe ou você não tem permissão`, 100, 33)
  const m = method.toUpperCase()
  const fn = routes.get(`${node.type}|${m}|${edge}`)
  const p = { ...params }
  delete p.access_token
  let out
  if (fn) out = await fn({ db: d, node, params: p, GraphError })
  else if (!edge && m === 'GET') out = node
  else if (!edge && m === 'POST') { Object.assign(node, p); out = { success: true } }
  else if (!edge && m === 'DELETE') { d.remove(node.id); out = { success: true } }
  else throw new GraphError(`(#100) ${m} ${node.type}/${edge} não é suportado no modo demonstração`, 100)
  return structuredClone(out ?? { success: true })
}
