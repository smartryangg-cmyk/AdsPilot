import React from 'react'
import { useApp } from '../App.jsx'
import { ACCOUNT_STATUS, DISABLE_REASON, brl, insight, money } from '../api.js'
import { Kpi, Loader, PageHead, useAsync } from '../components/ui.jsx'

export default function Overview() {
  const { api, go } = useApp()
  const state = useAsync(async () => {
    const accounts = await api.adAccounts()
    const camps = (await Promise.all(accounts.filter((a) => a.account_status === 1).map((a) =>
      api.campaigns(a.id).then((cs) => cs.map((c) => ({ ...c, _acc: a }))).catch(() => []),
    ))).flat()
    return { accounts, camps }
  }, [api])

  return (
    <>
      <PageHead title="Visão geral" sub="Resumo dos últimos 7 dias em todas as contas">
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {({ accounts, camps }) => {
          const tot = camps.reduce((t, c) => {
            const i = insight(c)
            t.spend += i.spend; t.results += i.results; t.clicks += i.clicks; t.impr += i.impressions
            return t
          }, { spend: 0, results: 0, clicks: 0, impr: 0 })
          const active = accounts.filter((a) => a.account_status === 1).length
          const problems = accounts.filter((a) => a.account_status !== 1)
          const issues = camps.filter((c) => c.status === 'ACTIVE' && c.effective_status !== 'ACTIVE')
          const top = [...camps].sort((a, b) => insight(b).spend - insight(a).spend).slice(0, 6)
          return (
            <>
              <div className="kpis">
                <Kpi label="Investimento (7d)" value={brl(tot.spend)} />
                <Kpi label="Resultados (7d)" value={tot.results.toLocaleString('pt-BR')} hint={tot.results ? `${brl(tot.spend / tot.results)} por resultado` : ''} />
                <Kpi label="CTR médio" value={tot.impr ? `${((tot.clicks / tot.impr) * 100).toFixed(2)}%` : '—'} />
                <Kpi label="Contas ativas" value={`${active} de ${accounts.length}`} tone={problems.length ? 'warn' : ''} hint={problems.length ? `${problems.length} com problema` : 'tudo certo'} />
              </div>

              <div className="grid2">
                <section className="card">
                  <div className="card-head"><h3>Alertas</h3></div>
                  {!problems.length && !issues.length && <div className="empty">Nenhum alerta agora.</div>}
                  <ul className="list">
                    {problems.map((a) => {
                      const [label, tone] = ACCOUNT_STATUS[a.account_status] || ['Status ' + a.account_status, 'warn']
                      return (
                        <li key={a.id}>
                          <span className={`dot ${tone}`} />
                          <div><strong>{a.name}</strong><small>{label}{DISABLE_REASON[a.disable_reason] ? ` · ${DISABLE_REASON[a.disable_reason]}` : ''} · saldo {money(a.balance, a.currency)}</small></div>
                          <button className="btn ghost sm" onClick={() => go('accounts')}>Ver</button>
                        </li>
                      )
                    })}
                    {issues.map((c) => (
                      <li key={c.id}>
                        <span className="dot warn" />
                        <div><strong>{c.name}</strong><small>Ligada, mas não está veiculando ({c.effective_status}) · {c._acc.name}</small></div>
                        <button className="btn ghost sm" onClick={() => go('campaigns')}>Ver</button>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="card">
                  <div className="card-head"><h3>Campanhas que mais gastam</h3></div>
                  <table className="tbl">
                    <thead><tr><th>Campanha</th><th className="r">Gasto</th><th className="r">Result.</th><th className="r">Custo/res.</th></tr></thead>
                    <tbody>
                      {top.map((c) => {
                        const i = insight(c)
                        return (
                          <tr key={c.id}>
                            <td><div className="cell-main">{c.name}</div><small className="muted">{c._acc.name}</small></td>
                            <td className="r">{brl(i.spend)}</td>
                            <td className="r">{i.results || '—'}</td>
                            <td className="r">{i.results ? brl(i.cpr) : '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </section>
              </div>
            </>
          )
        }}
      </Loader>
    </>
  )
}
