import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { brl, insight, money } from '../api.js'
import { Loader, Modal, PageHead, StatusBadge, downloadCSV, useAsync } from '../components/ui.jsx'

const PRESETS = [['today', 'Hoje'], ['yesterday', 'Ontem'], ['last_7d', 'Últimos 7 dias'], ['last_14d', 'Últimos 14 dias'], ['last_30d', 'Últimos 30 dias'], ['this_month', 'Este mês']]
const LEVEL_NAME = ['Campanhas', 'Conjuntos', 'Anúncios']

export default function Campaigns() {
  const { api, toast } = useApp()
  const accs = useAsync(() => api.adAccounts(), [api])
  const [acc, setAcc] = useState(() => sessionStorage.getItem('adspilot.account') || '')
  const [preset, setPreset] = useState('last_7d')
  const [path, setPath] = useState([]) // [{level, id, name}]
  const [sel, setSel] = useState(new Set())
  const [budgetFor, setBudgetFor] = useState(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    if (!acc && accs.data?.length) setAcc(accs.data[0].id)
  }, [accs.data, acc])
  useEffect(() => { setPath([]); setSel(new Set()) }, [acc])

  const level = path.length
  const parent = path[path.length - 1]
  const data = useAsync(async () => {
    if (!acc) return []
    if (level === 0) return api.campaigns(acc, preset)
    if (level === 1) return api.adsets(parent.id, preset)
    return api.ads(parent.id, preset)
  }, [api, acc, preset, level, parent?.id])

  const account = accs.data?.find((a) => a.id === acc)
  const rows = (data.data || []).filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))

  async function setStatus(ids, status) {
    try {
      await Promise.all(ids.map((id) => api.setStatus(id, status)))
      toast(`${ids.length} item(ns) ${status === 'ACTIVE' ? 'ativado(s)' : 'pausado(s)'}`)
      setSel(new Set())
      data.reload()
    } catch (e) { toast(e.message, 'bad') }
  }

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allSel = rows.length > 0 && rows.every((r) => sel.has(r.id))

  const totals = rows.reduce((t, r) => { const i = insight(r); t.spend += i.spend; t.results += i.results; t.clicks += i.clicks; t.impr += i.impressions; return t }, { spend: 0, results: 0, clicks: 0, impr: 0 })

  return (
    <>
      <PageHead title="Campanhas" sub="Veja resultados e ligue, pause ou ajuste orçamento em lote">
        <button className="btn ghost" onClick={() => downloadCSV(`${LEVEL_NAME[level].toLowerCase()}.csv`, rows.map((r) => { const i = insight(r); return { id: r.id, nome: r.name, status: r.effective_status, gasto: i.spend, impressoes: i.impressions, cliques: i.clicks, ctr: i.ctr, cpc: i.cpc, resultados: i.results, custo_resultado: i.cpr.toFixed(2) } }))}>Exportar CSV</button>
        <button className="btn" onClick={data.reload}>Atualizar</button>
      </PageHead>

      <div className="toolbar">
        <select className="input w-auto" value={acc} onChange={(e) => setAcc(e.target.value)}>
          {(accs.data || []).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.account_id})</option>)}
        </select>
        <select className="input w-auto" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input className="input" placeholder={`Filtrar ${LEVEL_NAME[level].toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="crumbs">
        <a onClick={() => { setPath([]); setSel(new Set()) }}>{account?.name || 'Conta'}</a>
        {path.map((p, i) => (
          <React.Fragment key={p.id}>
            <span>/</span>
            <a onClick={() => { setPath(path.slice(0, i + 1)); setSel(new Set()) }}>{p.name}</a>
          </React.Fragment>
        ))}
        <span className="muted"> · {LEVEL_NAME[level]}</span>
      </div>

      {sel.size > 0 && (
        <div className="bulkbar">
          <span>{sel.size} selecionado(s)</span>
          <button className="btn sm" onClick={() => setStatus([...sel], 'ACTIVE')}>Ativar</button>
          <button className="btn sm ghost" onClick={() => setStatus([...sel], 'PAUSED')}>Pausar</button>
        </div>
      )}

      <Loader state={data}>
        {() => (
          <div className="card flush">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="chk"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
                  <th>Liga</th><th>Nome</th><th>Status</th>{level < 2 && <th className="r">Orçamento</th>}
                  <th className="r">Gasto</th><th className="r">Impr.</th><th className="r">CTR</th><th className="r">CPC</th><th className="r">Result.</th><th className="r">Custo/res.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const i = insight(r)
                  const on = r.status === 'ACTIVE'
                  return (
                    <tr key={r.id} className={sel.has(r.id) ? 'sel' : ''}>
                      <td className="chk"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                      <td><button className={`switch ${on ? 'on' : ''}`} onClick={() => setStatus([r.id], on ? 'PAUSED' : 'ACTIVE')} aria-label="Ligar ou pausar"><i /></button></td>
                      <td>
                        {level < 2
                          ? <a className="cell-main link" onClick={() => { setPath([...path, { id: r.id, name: r.name }]); setSel(new Set()) }}>{r.name}</a>
                          : <div className="cell-main">{r.name}</div>}
                        <small className="muted mono">{r.id}{r.objective ? ` · ${r.objective.replace('OUTCOME_', '')}` : ''}</small>
                      </td>
                      <td><StatusBadge status={r.effective_status} /></td>
                      {level < 2 && (
                        <td className="r nowrap">
                          {r.daily_budget ? `${money(r.daily_budget, account?.currency)}/dia` : r.lifetime_budget ? `${money(r.lifetime_budget, account?.currency)} total` : <span className="muted">no {level === 0 ? 'conjunto' : 'campanha'}</span>}
                          {r.daily_budget && <button className="btn ghost xs" onClick={() => setBudgetFor(r)}>editar</button>}
                        </td>
                      )}
                      <td className="r">{brl(i.spend)}</td>
                      <td className="r">{i.impressions.toLocaleString('pt-BR')}</td>
                      <td className="r">{i.ctr.toFixed(2)}%</td>
                      <td className="r">{brl(i.cpc)}</td>
                      <td className="r">{i.results || '—'}</td>
                      <td className="r">{i.results ? brl(i.cpr) : '—'}</td>
                    </tr>
                  )
                })}
                {!rows.length && <tr><td colSpan={11} className="empty">Nada aqui.</td></tr>}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={level < 2 ? 5 : 4}>Total</td>
                    <td className="r">{brl(totals.spend)}</td>
                    <td className="r">{totals.impr.toLocaleString('pt-BR')}</td>
                    <td className="r">{totals.impr ? ((totals.clicks / totals.impr) * 100).toFixed(2) : 0}%</td>
                    <td className="r">{totals.clicks ? brl(totals.spend / totals.clicks) : '—'}</td>
                    <td className="r">{totals.results || '—'}</td>
                    <td className="r">{totals.results ? brl(totals.spend / totals.results) : '—'}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Loader>

      {budgetFor && <BudgetModal item={budgetFor} currency={account?.currency} onClose={() => setBudgetFor(null)} onSave={async (cents) => {
        try { await api.setBudget(budgetFor.id, cents); toast('Orçamento atualizado'); setBudgetFor(null); data.reload() } catch (e) { toast(e.message, 'bad') }
      }} />}
    </>
  )
}

function BudgetModal({ item, currency, onClose, onSave }) {
  const cur = Number(item.daily_budget) / 100
  const [v, setV] = useState(cur)
  const pct = (p) => setV(+(cur * (1 + p / 100)).toFixed(2))
  return (
    <Modal title="Orçamento diário" onClose={onClose}>
      <p className="muted">{item.name}</p>
      <label className="field">
        <span>Novo valor ({currency || 'BRL'})</span>
        <input className="input" type="number" min="1" step="0.01" value={v} onChange={(e) => setV(e.target.value)} />
      </label>
      <div className="row gap wrap">
        {[-30, -20, -10, 10, 20, 30].map((p) => <button key={p} className="btn ghost sm" onClick={() => pct(p)}>{p > 0 ? '+' : ''}{p}%</button>)}
      </div>
      <p className="muted small">Atual: {money(item.daily_budget, currency)}. Mudanças acima de 20% de uma vez costumam reiniciar o aprendizado.</p>
      <div className="row gap end">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn" onClick={() => onSave(Math.round(Number(v) * 100))}>Salvar</button>
      </div>
    </Modal>
  )
}
