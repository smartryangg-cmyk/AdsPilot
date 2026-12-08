import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { createClient } from '../api.js'
import { PageHead } from '../components/ui.jsx'

export default function Settings() {
  const { settings, setSettings, toast } = useApp()
  const [s, setS] = useState(settings)
  const [test, setTest] = useState(null)

  async function check() {
    setTest('testando…')
    try {
      const me = await createClient({ ...s, demo: false }).me()
      setTest(`Conectado como ${me.name} (${me.id})`)
    } catch (e) { setTest(`Falhou: ${e.message}`) }
  }

  return (
    <>
      <PageHead title="Configurações" sub="Como o AdsPilot se conecta à Meta" />
      <section className="card narrow">
        <label className="row gap">
          <button className={`switch ${s.demo ? 'on' : ''}`} onClick={() => setS({ ...s, demo: !s.demo })} aria-label="Modo demonstração"><i /></button>
          <span><strong>Modo demonstração</strong><br /><small className="muted">Usa dados fictícios. Desligue para usar suas contas reais.</small></span>
        </label>

        <label className="field">
          <span>Token de acesso (Marketing API)</span>
          <textarea className="input mono" rows={3} value={s.token} onChange={(e) => setS({ ...s, token: e.target.value.trim() })} placeholder="EAAB…" />
        </label>
        <label className="field">
          <span>Versão da Graph API</span>
          <input className="input w-auto" value={s.version} onChange={(e) => setS({ ...s, version: e.target.value.trim() })} />
        </label>

        <div className="row gap">
          <button className="btn ghost" disabled={!s.token} onClick={check}>Testar token</button>
          <button className="btn" onClick={() => { setSettings(s); toast('Configurações salvas') }}>Salvar</button>
        </div>
        {test && <p className="small">{test}</p>}

        <hr />
        <h3>Como conseguir um token</h3>
        <ol className="small steps">
          <li>Crie um app do tipo <b>Empresa</b> em developers.facebook.com e adicione o produto <b>Marketing API</b>.</li>
          <li>No <b>Explorador da Graph API</b>, escolha o app e gere um token de usuário com as permissões: <code>ads_read</code>, <code>ads_management</code>, <code>business_management</code>, <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code>, <code>pages_manage_engagement</code>, <code>pages_messaging</code>.</li>
          <li>Para uso contínuo, crie um <b>usuário do sistema</b> no seu BM e gere um token que não expira.</li>
        </ol>
        <p className="muted small">O token fica salvo só neste navegador (localStorage) e é enviado apenas para graph.facebook.com. Não use em computador compartilhado.</p>
      </section>
    </>
  )
}
