// Leitura dos BMs pela Business Management API (Graph API v26.0).
import { soft } from '../shared.js'

export const BM_FIELDS = 'id,name,created_time,verification_status,vertical,timezone_id,two_factor_type,link'
const ACC_FIELDS = 'id,account_id,name,account_status,currency'

const PENDING = [
  ['pending_owned_ad_accounts', 'ad_account', 'conta própria'],
  ['pending_client_ad_accounts', 'ad_account', 'conta de cliente'],
  ['pending_owned_pages', 'page', 'Página própria'],
  ['pending_client_pages', 'page', 'Página de cliente'],
]

export const listPeople = (api, id, o = {}) => api.list(`${id}/business_users`, { fields: 'id,name,email,role' }, o)
export const listInvites = (api, id, o = {}) => api.list(`${id}/pending_users`, { fields: 'id,email,role,status,created_time,expiration_time' }, o)
export const listSystemUsers = (api, id, o = {}) => api.list(`${id}/system_users`, { fields: 'id,name,role' }, o)
export const listOwned = (api, id, o = {}) => api.list(`${id}/owned_ad_accounts`, { fields: ACC_FIELDS }, o)
export const listClients = (api, id, o = {}) => api.list(`${id}/client_ad_accounts`, { fields: `${ACC_FIELDS},permitted_tasks` }, o)
export const listPartners = (api, id, o = {}) => api.list(`${id}/agencies`, { fields: 'id,name' }, o) // verificar em conta real
export const listPages = (api, id, o = {}) => api.list(`${id}/owned_pages`, { fields: 'id,name' }, o)
export const listPixels = (api, id, o = {}) => api.list(`${id}/owned_pixels`, { fields: 'id,name' }, o)

export async function listPending(api, id, o = {}) {
  const parts = await Promise.all(PENDING.map(([edge, key, kind]) =>
    soft(api.list(`${id}/${edge}`, { fields: `id,${key}{id,name},created_time` }, o), []).then((list) =>
      list.map((p) => ({ req_id: p.id, asset_id: p[key]?.id, name: p[key]?.name || p[key]?.id || p.id, kind, type: key })))))
  return parts.flat().filter((p) => p.asset_id)
}

export async function fetchPeople(api, bm, o = {}) {
  const [people, invites, system_users] = await Promise.all([
    soft(listPeople(api, bm.id, o), null), soft(listInvites(api, bm.id, o), null), soft(listSystemUsers(api, bm.id, o), null),
  ])
  return { people, invites, system_users }
}

export async function fetchAssets(api, bm, o = {}) {
  const [owned_accounts, client_accounts, pending_assets, partners, pages, client_pages, pixels, asset_groups] = await Promise.all([
    soft(listOwned(api, bm.id, o), null),
    soft(listClients(api, bm.id, o), null),
    soft(listPending(api, bm.id, o), null),
    soft(listPartners(api, bm.id, o), null),
    soft(listPages(api, bm.id, o), null),
    soft(api.list(`${bm.id}/client_pages`, { fields: 'id,name' }, o), null),
    soft(listPixels(api, bm.id, o), null),
    soft(api.list(`${bm.id}/business_asset_groups`, { fields: 'id,name' }, o), null), // verificar em conta real
  ])
  return { owned_accounts, client_accounts, pending_assets, partners, pages, client_pages, pixels, asset_groups }
}
