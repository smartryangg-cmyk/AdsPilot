import React from 'react'
import { fmtWhen, pageRole, TASK_LABEL, toIso } from './common.js'

const ext = (href, text) => (href && /^https?:\/\//.test(href)
  ? <a href={href} target="_blank" rel="noreferrer noopener" title={href}>{text || href}</a>
  : <span className="g-empty">—</span>)
const whenCell = (v) => (v ? <span title={fmtWhen(v)}>{fmtWhen(v)}</span> : <span className="g-empty">—</span>)

export const VERIFIED = { blue_verified: 'Selo azul', gray_verified: 'Selo cinza', pending: 'Em análise', not_verified: 'Não' }

export function pageStatus(r) {
  if (r.check_error) return ['Sem acesso', 'bad']
  if (r.is_published === false) return ['Despublicada', 'warn']
  if (r.is_published === true) return ['Publicada', 'ok']
  return ['Não verificada', 'mute']
}

export const pageColumns = [
  { id: 'status', title: 'Status', type: 'status', width: 130, value: (r) => pageStatus(r)[0], tone: (r) => pageStatus(r)[1] },
  { id: 'name', title: 'Página', type: 'text', width: 210, pinned: true, value: (r) => r.name },
  { id: 'id', title: 'ID da Página', type: 'id', width: 150, value: (r) => r.id },
  { id: 'note', title: 'Nota', type: 'text', width: 150, value: (r) => r.note },
  { id: 'category', title: 'Categoria', type: 'text', width: 150, filter: 'select', value: (r) => r.category },
  { id: 'followers', title: 'Seguidores', group: 'Público', type: 'number', width: 115, value: (r) => r.followers_count },
  { id: 'fans', title: 'Curtidas', group: 'Público', type: 'number', width: 105, value: (r) => r.fan_count },
  { id: 'reach_28d', title: 'Alcance 28 dias', group: 'Público', type: 'number', width: 130, value: (r) => r.reach_28d ?? null },
  { id: 'engagement_28d', title: 'Engajamento 28 dias', group: 'Público', type: 'number', width: 150, value: (r) => r.engagement_28d ?? null },
  { id: 'role', title: 'Meu papel', group: 'Acesso', type: 'text', width: 130, filter: 'select', value: (r) => pageRole(r.tasks) },
  { id: 'tasks', title: 'Minhas tarefas', group: 'Acesso', type: 'list', width: 190, hidden: true, value: (r) => (r.tasks || []).map((t) => TASK_LABEL[t] || t) },
  { id: 'published', title: 'Publicada', type: 'bool', width: 100, value: (r) => (r.is_published === undefined ? null : !!r.is_published) },
  { id: 'verified', title: 'Verificada', type: 'text', width: 110, filter: 'select', value: (r) => VERIFIED[r.verification_status] ?? r.verification_status ?? '' },
  { id: 'bm', title: 'BM dono', group: 'Acesso', type: 'text', width: 160, filter: 'select', value: (r) => r.business?.name },
  { id: 'bm_id', title: 'ID do BM', group: 'Acesso', type: 'id', width: 140, hidden: true, value: (r) => r.business?.id },
  { id: 'people', title: 'Pessoas do BM', group: 'Acesso', type: 'list', width: 190, value: (r) => r.people || [] },
  { id: 'admins', title: 'Qtde. de admins', group: 'Acesso', type: 'number', width: 125, hidden: true, value: (r) => (r.people ? r.people.filter((p) => p.tasks?.includes('MANAGE')).length : null) },
  { id: 'partners', title: 'BMs parceiros', group: 'Acesso', type: 'list', width: 170, value: (r) => r.partners || [] },
  { id: 'instagram', title: 'Instagram', group: 'Perfil', type: 'text', width: 140, value: (r) => (r.instagram_business_account?.username ? `@${r.instagram_business_account.username}` : r.instagram_business_account?.id || '') },
  { id: 'instagram_id', title: 'ID do Instagram', group: 'Perfil', type: 'id', width: 150, hidden: true, value: (r) => r.instagram_business_account?.id },
  { id: 'username', title: 'Nome de usuário', group: 'Perfil', type: 'text', width: 140, value: (r) => r.username },
  { id: 'link', title: 'Link', group: 'Perfil', type: 'text', width: 200, value: (r) => r.link, render: (r) => ext(r.link) },
  { id: 'phone', title: 'Telefone', group: 'Perfil', type: 'text', width: 140, value: (r) => r.phone },
  { id: 'website', title: 'Site', group: 'Perfil', type: 'text', width: 180, value: (r) => r.website, render: (r) => ext(r.website) },
  { id: 'email', title: 'E-mail', group: 'Perfil', type: 'text', width: 190, value: (r) => (r.emails || []).join(', ') },
  { id: 'about', title: 'Sobre', group: 'Perfil', type: 'text', width: 220, hidden: true, value: (r) => r.about },
  { id: 'description', title: 'Descrição', group: 'Perfil', type: 'text', width: 220, hidden: true, value: (r) => r.description },
  { id: 'unread', title: 'Mensagens não lidas', group: 'Atividade', type: 'number', width: 150, value: (r) => r.unread ?? null },
  { id: 'last_post', title: 'Último post', group: 'Atividade', type: 'date', width: 120, value: (r) => r.last_post },
  { id: 'webhooks', title: 'Webhooks do app', group: 'Atividade', type: 'list', width: 160, hidden: true, value: (r) => r.webhooks ?? [] },
]

export const POST_TYPE = {
  added_photos: 'Foto', added_video: 'Vídeo', shared_story: 'Link', mobile_status_update: 'Texto', created_note: 'Texto',
  created_event: 'Evento', published_story: 'Texto', wall_post: 'Texto', approved_friend: 'Outro', tagged_in_photo: 'Foto',
}
export function postState(r) {
  if (r.deleted) return ['Excluído', 'bad']
  if (r.is_published === false) return r.scheduled_publish_time ? ['Agendado', 'warn'] : ['Não publicado', 'mute']
  if (r.is_hidden) return ['Oculto', 'mute']
  return ['Publicado', 'ok']
}
const count = (x) => (x?.summary?.total_count ?? x?.count ?? null)
const brief = (s, n = 90) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

export const postColumns = [
  { id: 'state', title: 'Situação', type: 'status', width: 120, value: (r) => postState(r)[0], tone: (r) => postState(r)[1] },
  { id: 'page', title: 'Página', type: 'text', width: 160, pinned: true, filter: 'select', value: (r) => r.page_name },
  { id: 'message', title: 'Mensagem', type: 'text', width: 300, value: (r) => r.message || '', render: (r) => (r.message ? <span title={r.message}>{brief(r.message)}</span> : <span className="g-empty">(sem texto)</span>) },
  { id: 'type', title: 'Tipo', type: 'text', width: 90, filter: 'select', value: (r) => POST_TYPE[r.status_type] || (r.status_type ? 'Outro' : 'Texto') },
  { id: 'created', title: 'Criado em', type: 'date', width: 150, value: (r) => r.created_time, render: (r) => whenCell(r.created_time) },
  { id: 'scheduled', title: 'Agendado para', type: 'date', width: 150, value: (r) => (r.is_published === false ? toIso(r.scheduled_publish_time) : null), render: (r) => whenCell(r.is_published === false ? r.scheduled_publish_time : null) },
  { id: 'published', title: 'Publicado', type: 'bool', width: 100, value: (r) => r.is_published !== false },
  { id: 'hidden', title: 'Oculto', type: 'bool', width: 90, hidden: true, value: (r) => !!r.is_hidden },
  { id: 'reactions', title: 'Reações', group: 'Números', type: 'number', width: 100, value: (r) => count(r.reactions) },
  { id: 'comments', title: 'Comentários', group: 'Números', type: 'number', width: 115, value: (r) => count(r.comments) },
  { id: 'shares', title: 'Compartilhamentos', group: 'Números', type: 'number', width: 145, value: (r) => count(r.shares) ?? 0 },
  { id: 'permalink', title: 'Link permanente', type: 'text', width: 180, value: (r) => r.permalink_url, render: (r) => ext(r.permalink_url, 'abrir post') },
  { id: 'id', title: 'ID do post', type: 'id', width: 190, value: (r) => r.id },
  { id: 'page_id', title: 'ID da Página', type: 'id', width: 140, hidden: true, value: (r) => r.page_id },
]
