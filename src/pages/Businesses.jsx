import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { Badge, Loader, PageHead, copy, downloadCSV, useAsync } from '../components/ui.jsx'

const VERIF = {
  verified: ['Verificado', 'ok'],
  pending_submission: ['Envio pendente', 'warn'],
  pending_need_more_info: ['Precisa de mais informações', 'warn'],
  rejected: ['Rejeitado', 'bad'],
  not_verified: ['Não verificado', 'mute'],
}

export default function Businesses() {
  const { api, toast } = useApp()
  const state = useAsync(() => api.businesses(), [api])
  const [open, setOpen] = useState(null)

  return (
    <>
      <PageHead title="Business Managers" sub="Verificação, ativos e pessoas de cada BM">
        <button className="btn ghost" onClick={() => downloadCSV('business-managers.csv', (state.data || []).map((b) => ({ id: b.id, nome: b.name, verificacao: VERIF[b.verification_status]?.[0] || b.verification_status, contas: b.owned_ad_accounts?.summary?.total_count ?? '', paginas: b.owned_pages?.summary?.total_count ?? '', criado: b.created_time?.slice(0, 10) })))}>Exportar CSV</button>
        <button className="btn" onClick={state.reload}>Atualizar</button>
      </PageHead>
      <Loader state={state}>
        {(bms) => (
          <div className="card flush">
            <table className="tbl">
              <thead><tr><th>Business</th><th>Verificação</th><th className="r">Contas</th><th className="r">Páginas</th><th>Criado em</th><th></th></tr></thead>
              <tbody>
                {bms.map((b) => {
                  const [label, tone] = VERIF[b.verification_status] || [b.verification_status, 'mute']
                  return (
                    <React.Fragment key={b.id}>
                      <tr>
                        <td><div className="cell-main">{b.name}</div><small className="muted mono link" onClick={() => copy(b.id, toast)}>{b.id}</small></td>
                        <td><Badge tone={tone}>{label}</Badge></td>
                        <td className="r">{b.owned_ad_accounts?.summary?.total_count ?? '—'}</td>
                        <td className="r">{b.owned_pages?.summary?.total_count ?? '—'}</td>
                        <td>{b.created_time ? new Date(b.created_time).toLocaleDateString('pt-BR') : '—'}</td>
                        <td className="r nowrap">
                          <button className="btn ghost sm" onClick={() => setOpen(open === b.id ? null : b.id)}>Pessoas</button>
                          <a className="btn ghost sm" target="_blank" rel="noreferrer" href={`https://business.facebook.com/settings/?business_id=${b.id}`}>Abrir ↗</a>
                        </td>
                      </tr>
                      {open === b.id && <tr className="sub-row"><td colSpan={6}><BmUsers id={b.id} /></td></tr>}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Loader>
    </>
  )
}

function BmUsers({ id }) {
  const { api } = useApp()
  const st = useAsync(() => api.businessUsers(id), [api, id])
  return (
    <Loader state={st}>
      {(users) => (
        <ul className="chips">
          {users.map((u) => <li key={u.id}><b>{u.name}</b> <small className="muted">{u.email}</small> <Badge tone={u.role === 'ADMIN' ? 'ok' : 'mute'}>{u.role === 'ADMIN' ? 'Admin' : 'Funcionário'}</Badge></li>)}
          {!users.length && <li className="muted">Sem permissão para listar pessoas deste BM.</li>}
        </ul>
      )}
    </Loader>
  )
}
