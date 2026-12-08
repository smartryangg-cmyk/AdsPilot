// Leitura dos pixels pela API oficial: listagem, acessos e estatísticas.
import { soft } from '../shared.js'

export const PX_FIELDS = 'id,name,owner_business{id,name},owner_ad_account{id,account_id,name},creation_time,last_fired_time,is_unavailable,enable_automatic_matching,automatic_matching_fields'
const KEYS = ['id', 'name', 'owner_business', 'owner_ad_account', 'creation_time', 'last_fired_time', 'is_unavailable', 'enable_automatic_matching', 'automatic_matching_fields']
// só os campos pedidos (a resposta pode trazer mais coisas)
export const pickPixel = (p) => Object.fromEntries(KEYS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]))

// tarefas de pixel concedidas a pessoas e parceiros — verificar em conta real os valores aceitos
export const PX_ROLES = {
  edit: { label: 'Gerenciar', tasks: ['EDIT', 'ANALYZE', 'ADVERTISE', 'UPLOAD'] },
  advertise: { label: 'Anunciar e analisar', tasks: ['ADVERTISE', 'ANALYZE'] },
  analyze: { label: 'Só analisar', tasks: ['ANALYZE'] },
}
export const PX_ROLE_OPTIONS = Object.entries(PX_ROLES).map(([value, r]) => ({ value, label: r.label }))

const unix = (ms) => Math.floor(ms / 1000)

// soma os buckets de GET /{pixel}/stats?aggregation=event (um bucket por hora na API real)
export async function stats(api, id, { signal } = {}) {
  const now = Date.now()
  const since24 = now - 24 * 3600e3
  const res = await api.get(`${id}/stats`, { aggregation: 'event', start_time: unix(now - 7 * 24 * 3600e3), end_time: unix(now) }, { signal })
  let ev24 = 0
  let ev7d = 0
  const by = {}
  for (const b of res.data || []) {
    const items = b.data || (b.value ? [b] : [])
    const recent = !b.start_time || new Date(b.start_time).getTime() >= since24
    for (const d of items) {
      const n = Number(d.count) || 0
      ev7d += n
      if (recent) ev24 += n
      by[d.value] = (by[d.value] || 0) + n
    }
  }
  const top_events = Object.entries(by).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([event, count]) => ({ event, count }))
  return { ev24, ev7d, top_events }
}

export const refreshAccounts = (api, row, o) => api.list(`${row.id}/shared_accounts`, { business: row.owner_business.id, fields: 'id,account_id,name' }, o)
  .then((l) => l.map((a) => ({ id: a.id, name: a.name })))
export const refreshAgencies = (api, row, o) => api.list(`${row.id}/shared_agencies`, { fields: 'id,name' }, o).then((l) => l.map((a) => ({ id: a.id, name: a.name })))
export const refreshPeople = (api, row, o) => api.list(`${row.id}/assigned_users`, { business: row.owner_business.id, fields: 'id,name,tasks' }, o)

// contas, parceiros e pessoas; sem BM dono, fica com as contas onde o pixel apareceu na carga
export async function access(api, row, o) {
  if (!row.owner_business?.id) return { accounts: row.found_in || [], agencies: [], people: [] }
  const [accounts, agencies, people] = await Promise.all([
    soft(refreshAccounts(api, row, o), row.found_in || []),
    soft(refreshAgencies(api, row, o), []),
    soft(refreshPeople(api, row, o), []),
  ])
  return { accounts, agencies, people }
}

// código base padrão (igual ao campo `code` do pixel, trocando só o ID)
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

// SHA-256 em hexadecimal, no navegador (crypto.subtle), para dados do usuário da API de Conversões
export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
