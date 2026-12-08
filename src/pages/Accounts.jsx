import React, { useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { ACCOUNT_STATUS, DISABLE_REASON, money } from '../api.js'
import { Badge, Loader, PageHead, copy, downloadCSV, useAsync } from '../components/ui.jsx'

export default function Accounts() {
  const { api, toast, go } = useApp()
  const state = useAsync(() => api.adAccounts(), [api])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [sel, setSel] = useState(new Set())

  const rows = useMemo(() => (state.data || []).filter((a) => {
    const t = `${a.name} ${a.account_id} ${a.business?.name || ''}`.toLowerCase()
    if (q && !t.includes(q.toLowerCase())) return false
    if (status === 'active' && a.account_status !== 1) return false
    if (status === 'problem' && a.account_status === 1) return false
    return true
  }), [state.data, q, status])

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allSel = rows.length > 0 && rows.every((r) => sel.has(r.id))
  const selected = rows.filter((r) => sel.has(r.id))
  const target = selected.length ? selected : rows

  const exportRows = () => downloadCSV('contas-de-anuncio.csv', target.map((a) => ({
    id: a.account_id, nome: a.name, status: ACCOUNT_STATUS[a.account_status]?.[0] || a.account_status,
    motivo: DISABLE_REASON[a.disable_reason] || '', moeda: a.currency, gasto_total: Number(a.amount_spent || 0) / 100,
    saldo: Number(a.balance || 0) / 100, limite: a.spend_cap ? Number(a.spend_cap) / 100 : '', bm: a.business?.name || '',
    pagamento: a.funding_source_details?.display_string || '', fuso: a.timezone_name,
  })))

  return (
    <>
      <PageHead title="Contas de anúncio" sub="Status, saldo, limite e forma de pagamento de todas as contas que seu token alcança">
        <button className="btn ghost" onClick={() => copy(target.map((a) => a.account_id).join('\n'), toast)}>Copiar IDs</button>
        <button className="btn ghost" onClick={exportRows}>Exportar CSV</button>
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <div className="toolbar">
        <input className="input" placeholder="Buscar por nome, ID ou BM" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Todos os status</option>
          <option value="active">Somente ativas</option>
          <option value="problem">Com problema</option>
        </select>
        {selected.length > 0 && <span className="muted">{selected.length} selecionada(s)</span>}
      </div>
      <Loader state={state}>
        {() => (
          <div className="card flush">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="chk"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
                  <th>Conta</th><th>Status</th><th className="r">Gasto total</th><th className="r">Saldo devedor</th><th className="r">Limite</th><th>Pagamento</th><th>BM</th><th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const [label, tone] = ACCOUNT_STATUS[a.account_status] || ['Status ' + a.account_status, 'warn']
                  const used = a.spend_cap ? Number(a.amount_spent) / Number(a.spend_cap) : null
                  return (
                    <tr key={a.id} className={sel.has(a.id) ? 'sel' : ''}>
                      <td className="chk"><input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} /></td>
                      <td>
                        <div className="cell-main">{a.name}</div>
                        <small className="muted mono link" onClick={() => copy(a.account_id, toast)} title="Copiar ID">{a.account_id}</small>
                        <small className="muted"> · {a.currency} · {a.timezone_name}</small>
                      </td>
                      <td>
                        <Badge tone={tone}>{label}</Badge>
                        {DISABLE_REASON[a.disable_reason] && <div><small className="muted">{DISABLE_REASON[a.disable_reason]}</small></div>}
                      </td>
                      <td className="r">{money(a.amount_spent, a.currency)}</td>
                      <td className="r">{money(a.balance, a.currency)}</td>
                      <td className="r">
                        {a.spend_cap ? money(a.spend_cap, a.currency) : <span className="muted">sem limite</span>}
                        {used !== null && <div className="bar"><i style={{ width: `${Math.min(100, used * 100)}%` }} /></div>}
                      </td>
                      <td><small>{a.funding_source_details?.display_string || '—'}</small></td>
                      <td><small>{a.business?.name || '—'}</small></td>
                      <td className="r nowrap">
                        <button className="btn ghost sm" onClick={() => { sessionStorage.setItem('adspilot.account', a.id); go('campaigns') }}>Campanhas</button>
                        <a className="btn ghost sm" target="_blank" rel="noreferrer" href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${a.account_id}`}>Abrir ↗</a>
                      </td>
                    </tr>
                  )
                })}
                {!rows.length && <tr><td colSpan={9} className="empty">Nenhuma conta encontrada.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Loader>
    </>
  )
}
