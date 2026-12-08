// Modo demonstração: rotas de usuário usadas pelas telas de utilitários e configurações.
// (Só rotas do tipo `user`; Páginas, posts e conversas são de outros módulos.)
const GRANTED = ['ads_management', 'ads_read', 'business_management', 'pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'pages_manage_engagement', 'pages_messaging', 'public_profile']
const DECLINED = ['pages_manage_metadata']

export function extend(db) {
  const me = db.get(db.meId)
  if (me && !me.permissions) me.permissions = [...GRANTED.map((p) => ({ permission: p, status: 'granted' })), ...DECLINED.map((p) => ({ permission: p, status: 'declined' }))]
  // nomes de usuário das Páginas de demonstração (para "Resolver pela API" em Extrair IDs)
  const usernames = { pg_1: 'lojaaurora', pg_2: 'clinicavita', pg_3: 'prismaeducacao' }
  for (const [id, u] of Object.entries(usernames)) { const p = db.get(id); if (p && !p.username) p.username = u }
}

export function register(on) {
  // GET /me/permissions → { data: [{ permission, status: 'granted' | 'declined' }] }
  on('user', 'GET', 'permissions', ({ node }) => ({ data: node.permissions || [] }))
}
