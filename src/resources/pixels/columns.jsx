// Colunas da grade de Pixels.
import React from 'react'

export const SITUACAO = {
  ativo: ['Ativo', 'ok'],
  sem: ['Sem eventos recentes', 'warn'],
  nunca: ['Nunca disparou', 'bad'],
  indisponivel: ['Indisponível', 'bad'],
}
export function situacao(r) {
  if (r.is_unavailable) return 'indisponivel'
  if (!r.last_fired_time) return 'nunca'
  return Date.now() - new Date(r.last_fired_time).getTime() < 24 * 3600e3 ? 'ativo' : 'sem'
}

export const ago = (iso) => {
  if (!iso) return ''
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (Number.isNaN(m)) return ''
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `há ${h} h`
  return `há ${Math.round(h / 24)} dias`
}
const num = (v) => (v === null || v === undefined ? null : v)

export const columns = [
  { id: 'status', title: 'Situação', type: 'status', width: 170, value: (r) => SITUACAO[situacao(r)][0], tone: (r) => SITUACAO[situacao(r)][1] },
  { id: 'name', title: 'Pixel', type: 'text', width: 230, pinned: true, value: (r) => r.name },
  { id: 'id', title: 'ID do pixel', type: 'id', width: 150, value: (r) => r.id },
  { id: 'note', title: 'Nota', type: 'text', width: 150, value: (r) => r.note },
  { id: 'last_fired', title: 'Último disparo', group: 'Eventos', type: 'date', width: 130, filter: 'date', value: (r) => r.last_fired_time || null,
    render: (r) => (r.last_fired_time ? <span title={new Date(r.last_fired_time).toLocaleString('pt-BR')}>{ago(r.last_fired_time)}</span> : <span className="g-empty">nunca</span>) },
  { id: 'ev24', title: 'Eventos 24 h', group: 'Eventos', type: 'number', width: 135, value: (r) => num(r.ev24) },
  { id: 'ev7d', title: 'Eventos 7 dias', group: 'Eventos', type: 'number', width: 140, value: (r) => num(r.ev7d) },
  { id: 'top_events', title: 'Principais eventos (7 dias)', group: 'Eventos', type: 'list', width: 240,
    value: (r) => (r.top_events || []).map((e) => `${e.event}: ${Number(e.count).toLocaleString('pt-BR')}`),
    render: (r) => (r.top_events?.length ? <span title={r.top_events.map((e) => `${e.event}: ${Number(e.count).toLocaleString('pt-BR')}`).join('\n')}>{r.top_events.slice(0, 3).map((e) => e.event).join(', ')}</span> : <span className="g-empty">—</span>) },
  { id: 'bm', title: 'BM dono', group: 'Acesso', type: 'text', width: 170, filter: 'select', value: (r) => r.owner_business?.name },
  { id: 'bm_id', title: 'ID do BM dono', group: 'Acesso', type: 'id', width: 140, hidden: true, value: (r) => r.owner_business?.id },
  { id: 'owner_account', title: 'Conta que criou', group: 'Acesso', type: 'text', width: 190, hidden: true, value: (r) => r.owner_ad_account?.name || r.owner_ad_account?.id },
  { id: 'accounts_count', title: 'Qtde. de contas', group: 'Acesso', type: 'number', width: 140, value: (r) => (r.accounts || []).length },
  { id: 'accounts', title: 'Contas compartilhadas', group: 'Acesso', type: 'list', width: 230, value: (r) => r.accounts || [] },
  { id: 'agencies', title: 'BMs/agências com acesso', group: 'Acesso', type: 'list', width: 200, value: (r) => r.agencies || [] },
  { id: 'people', title: 'Pessoas', group: 'Acesso', type: 'list', width: 180, hidden: true, value: (r) => r.people || [] },
  { id: 'aam', title: 'Correspondência avançada', group: 'Configuração', type: 'bool', width: 170, value: (r) => !!r.enable_automatic_matching },
  { id: 'aam_fields', title: 'Campos da correspondência', group: 'Configuração', type: 'list', width: 180, hidden: true, value: (r) => r.automatic_matching_fields || [] },
  { id: 'created', title: 'Criado em', type: 'date', width: 120, value: (r) => r.creation_time },
]
