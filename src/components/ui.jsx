import React, { useCallback, useEffect, useState } from 'react'

export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    return Promise.resolve()
      .then(fn)
      .then((data) => setState({ loading: false, data, error: null }))
      .catch((error) => setState({ loading: false, data: null, error }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  return { ...state, reload: run }
}

export function useLocal(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial } catch { return initial }
  })
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)) }, [key, v])
  return [v, setV]
}

export const Badge = ({ tone = 'mute', children }) => <span className={`badge ${tone}`}>{children}</span>

export function StatusBadge({ status }) {
  const map = {
    ACTIVE: ['Ativo', 'ok'], PAUSED: ['Pausado', 'mute'], DELETED: ['Excluído', 'bad'], ARCHIVED: ['Arquivado', 'mute'],
    WITH_ISSUES: ['Com problemas', 'warn'], ACCOUNT_PAYMENT_ISSUE: ['Problema de pagamento', 'bad'],
    CAMPAIGN_PAUSED: ['Campanha pausada', 'mute'], ADSET_PAUSED: ['Conjunto pausado', 'mute'],
    DISAPPROVED: ['Reprovado', 'bad'], PENDING_REVIEW: ['Em análise', 'warn'], IN_PROCESS: ['Processando', 'warn'],
  }
  const [label, tone] = map[status] || [status, 'mute']
  return <Badge tone={tone}>{label}</Badge>
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      <div className="row gap">{children}</div>
    </div>
  )
}

export function Loader({ state, children }) {
  if (state.loading && !state.data) return <div className="empty">Carregando…</div>
  if (state.error) return <div className="alert bad">Erro: {state.error.message}</div>
  return children(state.data)
}

export function Kpi({ label, value, hint, tone }) {
  return (
    <div className={`kpi ${tone || ''}`}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost sm" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function downloadCSV(filename, rows) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = filename
  a.click()
}

export function copy(text, toast) {
  navigator.clipboard?.writeText(text).then(() => toast?.('Copiado'), () => toast?.('Não foi possível copiar'))
}

export const timeAgo = (iso) => {
  if (!iso) return '—'
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `há ${h} h`
  return `há ${Math.round(h / 24)} dias`
}
