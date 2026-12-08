// Recurso: Pixels (conjuntos de dados da Meta) de todas as contas de anúncio e BMs do token.
import { mapLimit, soft, notes, myBusinessUsers } from '../shared.js'
import { columns, situacao, SITUACAO } from './columns.jsx'
import { PX_FIELDS, pickPixel, stats, access, baseCode } from './data.js'
import utilities from './utilities.js'

export default {
  id: 'pixels',
  title: 'Pixels',
  subtitle: 'Saúde, eventos, contas e parceiros de todos os pixels que seu token alcança',
  nav: { group: 'Anúncios', label: 'Pixels', icon: '◉', order: 30 },
  exportName: 'pixels',
  rowId: (row) => row.id,

  async load(api, { signal } = {}) {
    const o = { signal }
    const [accounts, businesses, mine] = await Promise.all([
      api.list('me/adaccounts', { fields: 'id,account_id,name,business{id,name}' }, o),
      soft(api.list('me/businesses', { fields: 'id,name' }, o), []),
      myBusinessUsers(api),
    ])
    const byId = new Map()
    const add = (p, from) => {
      const cur = byId.get(p.id) || { ...pickPixel(p), found_in: [], loaded_from: [] }
      if (from.account && !cur.found_in.some((a) => a.id === from.account.id)) cur.found_in.push({ id: from.account.id, name: from.account.name })
      if (from.bm && !cur.loaded_from.some((b) => b.id === from.bm.id)) cur.loaded_from.push({ id: from.bm.id, name: from.bm.name })
      for (const [k, v] of Object.entries(pickPixel(p))) if (cur[k] === undefined) cur[k] = v
      byId.set(p.id, cur)
    }
    await mapLimit(accounts, 4, async (account) => {
      for (const p of await soft(api.list(`${account.id}/adspixels`, { fields: PX_FIELDS }, o), [])) add(p, { account })
    })
    // pixels do BM: se a borda não existir (ou faltar permissão), seguimos só com os das contas
    await mapLimit(businesses, 3, async (bm) => {
      for (const edge of ['owned_pixels', 'client_pixels']) for (const p of await soft(api.list(`${bm.id}/${edge}`, { fields: PX_FIELDS }, o), [])) if (p?.id) add(p, { bm })
    })
    const saved = notes.all('pixels')
    const rows = [...byId.values()]
    await mapLimit(rows, 4, async (row) => {
      // achado só pelo BM: a borda do BM traz poucos campos, completa pelo nó
      if (!row.found_in.length) Object.assign(row, await soft(api.get(row.id, { fields: PX_FIELDS }, o).then(pickPixel), {}))
      Object.assign(row, await access(api, row, o), await soft(stats(api, row.id, o), { ev24: null, ev7d: null, top_events: [] }))
      row.note = saved[row.id] || ''
      row.my_user = mine[row.owner_business?.id] || null
    })
    return rows
  },

  reloadGroups: [
    { id: 'dados', title: 'Situação e configuração' },
    { id: 'eventos', title: 'Eventos (24 h e 7 dias)' },
    { id: 'acesso', title: 'Contas, parceiros e pessoas' },
  ],
  async reloadInfo(api, row, groups, { signal } = {}) {
    const o = { signal }
    const all = !groups.length
    const patch = {}
    if (all || groups.includes('dados')) Object.assign(patch, pickPixel(await api.get(row.id, { fields: PX_FIELDS }, o)))
    if (all || groups.includes('eventos')) Object.assign(patch, await stats(api, row.id, o))
    if (all || groups.includes('acesso')) Object.assign(patch, await access(api, { ...row, ...patch }, o))
    delete patch.id
    return patch
  },

  columns,
  filters: [
    { id: 'situacao', title: 'Situação', options: Object.entries(SITUACAO).map(([value, [label]]) => ({ value, label })), test: (r, v) => situacao(r) === v },
    { id: 'aam', title: 'Correspondência avançada', options: [{ value: 'on', label: 'Ligada' }, { value: 'off', label: 'Desligada' }], test: (r, v) => (v === 'on') === !!r.enable_automatic_matching },
    { id: 'parceiros', title: 'Compartilhamento', options: [{ value: 'com', label: 'Com BM parceiro' }, { value: 'sem', label: 'Sem BM parceiro' }, { value: 'varias', label: 'Em 2 ou mais contas' }],
      test: (r, v) => (v === 'varias' ? (r.accounts || []).length >= 2 : (v === 'com') === (r.agencies || []).length > 0) },
  ],
  copyOptions: [
    { id: 'idnome', title: 'ID | Nome', get: (r) => `${r.id} | ${r.name}` },
    { id: 'codigo', title: 'código base do pixel', get: (r) => r.code || baseCode(r.id) },
    { id: 'contas', title: 'contas compartilhadas', get: (r) => (r.accounts || []).map((a) => `${a.id} | ${a.name}`) },
    { id: 'parceiros', title: 'BMs com acesso', get: (r) => (r.agencies || []).map((a) => `${a.id} | ${a.name}`) },
    { id: 'bm', title: 'BM dono', get: (r) => (r.owner_business ? `${r.owner_business.id} | ${r.owner_business.name}` : null) },
  ],
  utilities,
  unavailable: [
    { title: 'ID do ativo (Asset ID)', reason: 'api', note: 'É um identificador interno do Business Suite; a Graph API não o expõe.' },
    { title: 'Excluir pixel', reason: 'api', note: 'A Meta não permite apagar pixels, nem pela API nem pela interface. Para aposentar um pixel, remova os compartilhamentos.' },
    { title: 'Transferir o pixel para outro BM', reason: 'api', note: 'A posse não muda pela API; use “Compartilhar com BM parceiro” para dar acesso.' },
    { title: 'Verificação de domínio e eventos priorizados', reason: 'api', note: 'Ficam no Gerenciador de Eventos e nas configurações do BM; não há endpoint de pixel para isso.' },
  ],
}
