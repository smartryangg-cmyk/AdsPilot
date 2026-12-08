import React, { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { createClient } from '../api.js'
import { Modal, PageHead } from '../components/ui.jsx'
import { ACCENTS, DEFAULT_ACCENT, applyTheme, loadTheme, saveTheme } from '../core/theme.js'
import { isNotifyReady, loadNotify, saveNotify, sendTelegram } from '../core/notify.js'
import { buildBackup, restoreBackup, storageEntries, PREFIX } from '../tools/backup.js'
import { downloadJSON, readFileText } from '../tools/download.js'
import './pages.css'

export const PERMISSIONS = [
  ['ads_management', 'Gerenciar anúncios'],
  ['ads_read', 'Ler anúncios e relatórios'],
  ['business_management', 'Gerenciar Business Managers'],
  ['pages_show_list', 'Listar suas Páginas'],
  ['pages_manage_posts', 'Publicar nas Páginas'],
  ['pages_read_engagement', 'Ler posts e comentários'],
  ['pages_manage_engagement', 'Responder comentários'],
  ['pages_messaging', 'Mensagens do Messenger'],
  ['pages_manage_metadata', 'Configurações das Páginas'],
]
export const MODULES = [
  ['Contas de anúncio e campanhas', ['ads_read', 'ads_management']],
  ['Pixels', ['ads_management', 'business_management']],
  ['Business Managers', ['business_management']],
  ['Minhas páginas', ['pages_show_list', 'pages_manage_metadata']],
  ['Publicar em páginas', ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement']],
  ['Resposta automática', ['pages_show_list', 'pages_read_engagement', 'pages_manage_engagement']],
  ['Mensagens', ['pages_show_list', 'pages_messaging']],
]

const fmtDate = (unix) => new Date(unix * 1000).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export default function Settings() {
  const { settings, setSettings, toast } = useApp()
  const [s, setS] = useState(settings)
  const [check, setCheck] = useState(null) // { loading } | { error } | { me, perms, debug }
  const [theme, setThemeState] = useState(loadTheme)
  const [notify, setNotify] = useState(loadNotify)
  const [notifyMsg, setNotifyMsg] = useState(null)
  const [withSecrets, setWithSecrets] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const fileRef = useRef(null)
  const dirty = JSON.stringify(s) !== JSON.stringify(settings)

  const setTheme = (patch) => { const t = { ...theme, ...patch }; setThemeState(t); saveTheme(t); applyTheme(t) }

  async function verify() {
    setCheck({ loading: true })
    const api = createClient({ ...s })
    try {
      const me = await api.get('me', { fields: 'id,name' })
      let perms = null, permError = ''
      try { perms = (await api.get('me/permissions')).data || [] } catch (e) { permError = e.message }
      let debug = null
      if (!s.demo) {
        // validade: só vem se o token puder consultar debug_token (ex.: administrador do app)
        try { debug = (await api.get('debug_token', { input_token: s.token })).data || null } catch { /* a API não informou */ }
      }
      setCheck({ me, perms, permError, debug })
    } catch (e) {
      setCheck({ error: e.message })
    }
  }

  async function testTelegram() {
    setNotifyMsg({ loading: true })
    try {
      await sendTelegram(notify, 'AdsPilot · mensagem de teste. Os avisos de fim de execução chegarão aqui.')
      setNotifyMsg({ ok: 'Mensagem de teste enviada.' })
    } catch (e) { setNotifyMsg({ error: e.message }) }
  }

  function exportAll() {
    const data = buildBackup(storageEntries(localStorage), { includeSecrets: withSecrets })
    downloadJSON(`adspilot-backup-${new Date().toISOString().slice(0, 10)}.json`, data)
    toast(withSecrets ? 'Backup exportado com os tokens: guarde em local seguro' : 'Backup exportado (sem tokens)')
  }

  async function importAll(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const json = JSON.parse(await readFileText(f))
      const current = Object.fromEntries(storageEntries(localStorage))
      const entries = restoreBackup(json, current)
      for (const [k, v] of entries) localStorage.setItem(k, v)
      toast(`${entries.length} item(ns) importado(s). Recarregando…`)
      setTimeout(() => location.reload(), 900)
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Arquivo não é um JSON válido' : err.message, 'bad')
    }
  }

  function clearAll() {
    for (const [k] of storageEntries(localStorage)) localStorage.removeItem(k)
    for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k?.startsWith(PREFIX)) sessionStorage.removeItem(k) }
    applyTheme(loadTheme())
    location.reload()
  }

  const granted = new Set((check?.perms || []).filter((p) => p.status === 'granted').map((p) => p.permission))
  const declined = new Set((check?.perms || []).filter((p) => p.status === 'declined').map((p) => p.permission))

  return (
    <>
      <PageHead title="Configurações" sub="Conexão com a Meta, aparência, avisos e dados guardados neste navegador" />
      <div className="u-settings">
        <section className="card" data-section="conexao">
          <h3>Conexão com a Meta</h3>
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
          <div className="row gap wrap">
            <button className="btn ghost" disabled={!s.demo && !s.token} onClick={verify}>{check?.loading ? 'Verificando…' : s.demo ? 'Verificar (demonstração)' : 'Verificar token'}</button>
            <button className="btn" onClick={() => { setSettings(s); toast('Configurações salvas') }}>Salvar</button>
            {dirty && <small className="muted">alterações não salvas</small>}
          </div>
          {check?.error && <p className="u-err" data-testid="token-check">Falhou: {check.error}</p>}
          {check?.me && (
            <div className="u-stack" data-testid="token-check">
              <p className="u-ok">Conectado como <b>{check.me.name}</b> ({check.me.id}){s.demo ? ' · demonstração' : ''}</p>
              {check.debug && (
                <p className="small">
                  Validade: {check.debug.expires_at ? `expira em ${fmtDate(check.debug.expires_at)}` : 'não expira'}
                  {check.debug.data_access_expires_at ? ` · acesso aos dados até ${fmtDate(check.debug.data_access_expires_at)}` : ''}
                  {check.debug.is_valid === false ? ' · token inválido' : ''}
                </p>
              )}
              {!check.debug && <p className="u-hint">Validade: {s.demo ? 'não se aplica em demonstração.' : 'a API não informou (debug_token só responde para administradores do app). Tokens de usuário do sistema não expiram.'}</p>}
              {check.permError && <p className="u-err">Não deu para ler as permissões: {check.permError}</p>}
              {check.perms && (
                <>
                  <strong className="small">Permissões</strong>
                  <div className="u-perm">
                    {PERMISSIONS.map(([p, label]) => (
                      <React.Fragment key={p}>
                        <span><code>{p}</code> <small className="muted">{label}</small></span>
                        {granted.has(p) ? <span className="badge ok">concedida</span> : declined.has(p) ? <span className="badge bad">recusada</span> : <span className="badge warn">faltando</span>}
                      </React.Fragment>
                    ))}
                  </div>
                  <strong className="small">Por módulo</strong>
                  <div className="u-modules">
                    {MODULES.map(([name, need]) => {
                      const miss = need.filter((p) => !granted.has(p))
                      return (
                        <div key={name} className="u-module" data-module={name}>
                          <strong>{name}</strong>
                          {miss.length ? <span className="badge warn" style={{ alignSelf: 'flex-start' }}>falta {miss.join(', ')}</span> : <span className="badge ok" style={{ alignSelf: 'flex-start' }}>pronto</span>}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}
          <p className="u-hint">O token fica salvo só neste navegador (localStorage) e é enviado apenas para graph.facebook.com. Não use em computador compartilhado.</p>
        </section>

        <section className="card" data-section="aparencia">
          <h3>Aparência</h3>
          <div className="row gap wrap">
            <span className="small u-grow">Tema</span>
            <div className="u-seg" role="radiogroup" aria-label="Tema">
              {[['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => (
                <button key={v} role="radio" aria-checked={theme.mode === v} className={theme.mode === v ? 'on' : ''} onClick={() => setTheme({ mode: v })} data-theme-mode={v}>{l}</button>
              ))}
            </div>
          </div>
          <div className="row gap wrap">
            <span className="small u-grow">Cor de destaque</span>
            <div className="u-swatches">
              {ACCENTS.map(([c, name]) => <button key={c} className={`u-swatch ${theme.accent.toLowerCase() === c ? 'on' : ''}`} style={{ background: c }} title={name} aria-label={name} onClick={() => setTheme({ accent: c })} />)}
              <input type="color" value={theme.accent} onChange={(e) => setTheme({ accent: e.target.value })} aria-label="Outra cor" title="Outra cor" />
              {theme.accent.toLowerCase() !== DEFAULT_ACCENT && <button className="btn ghost xs" onClick={() => setTheme({ accent: DEFAULT_ACCENT })}>Padrão</button>}
            </div>
          </div>
          <p className="u-hint">Aplicado na hora e lembrado neste navegador.</p>
        </section>

        <section className="card" data-section="telegram">
          <div className="u-section-title">
            <h3>Aviso no Telegram ao fim de execuções</h3>
            <button className={`switch ${notify.enabled ? 'on' : ''}`} onClick={() => { const n = { ...notify, enabled: !notify.enabled }; setNotify(n); saveNotify(n) }} aria-label="Ligar aviso no Telegram"><i /></button>
          </div>
          <p className="u-hint">Crie um bot com o @BotFather, mande qualquer mensagem para ele e use o seu chat id. Ao terminar uma execução de utilitários, uma publicação ou uma rodada de respostas, o AdsPilot manda um resumo.</p>
          <div className="u-split">
            <label className="field"><span>Token do bot</span><input className="input mono" type="password" autoComplete="off" value={notify.botToken} onChange={(e) => setNotify({ ...notify, botToken: e.target.value.trim() })} placeholder="123456:ABC…" /></label>
            <label className="field"><span>Chat id</span><input className="input mono" value={notify.chatId} onChange={(e) => setNotify({ ...notify, chatId: e.target.value.trim() })} placeholder="ex.: 123456789" /></label>
          </div>
          <div className="row gap wrap">
            <button className="btn ghost" disabled={!isNotifyReady(notify) || notifyMsg?.loading} onClick={testTelegram}>{notifyMsg?.loading ? 'Enviando…' : 'Enviar teste'}</button>
            <button className="btn" onClick={() => { saveNotify(notify); toast('Aviso do Telegram salvo') }}>Salvar</button>
          </div>
          {notifyMsg?.ok && <p className="u-ok">{notifyMsg.ok}</p>}
          {notifyMsg?.error && <p className="u-err">Falhou: {notifyMsg.error}</p>}
          <p className="u-hint"><b>O token do bot fica só neste navegador</b> e é enviado apenas para api.telegram.org.</p>
        </section>

        <section className="card" data-section="backup">
          <h3>Backup das configurações e dados locais</h3>
          <p className="u-hint">Inclui biblioteca, regras e histórico de respostas, respostas rápidas, tema, colunas das grades e demais dados do AdsPilot neste navegador.</p>
          <label className="u-check"><input type="checkbox" checked={withSecrets} onChange={(e) => setWithSecrets(e.target.checked)} /> Incluir o token de acesso da Meta e o token do bot (cuidado ao compartilhar o arquivo)</label>
          <div className="row gap wrap">
            <button className="btn ghost" onClick={exportAll}>Exportar JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importAll} data-testid="backup-import" />
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>Importar JSON</button>
          </div>
          <p className="u-hint">Ao importar, os dados do arquivo substituem os atuais com o mesmo nome; se o arquivo não tiver token, o token atual é mantido.</p>
        </section>

        <section className="card u-danger-zone" data-section="apagar">
          <h3>Apagar dados locais</h3>
          <p className="u-hint">Remove deste navegador tudo o que o AdsPilot guardou (token, biblioteca, regras, histórico, preferências). Não mexe em nada na Meta.</p>
          <div><button className="btn ghost danger" onClick={() => setConfirmClear(true)}>Apagar dados locais…</button></div>
        </section>

        <section className="card" data-section="ajuda">
          <h3>Como conseguir um token</h3>
          <ol className="small steps">
            <li>Crie um app do tipo <b>Empresa</b> em developers.facebook.com e adicione o produto <b>Marketing API</b>.</li>
            <li>No <b>Explorador da Graph API</b>, escolha o app e gere um token de usuário com as permissões: {PERMISSIONS.map(([p]) => <code key={p}>{p} </code>)}.</li>
            <li>Para uso contínuo, crie um <b>usuário do sistema</b> no seu BM e gere um token que não expira.</li>
          </ol>
        </section>
      </div>

      {confirmClear && (
        <Modal title="Apagar dados locais?" onClose={() => setConfirmClear(false)}>
          <p>Isso apaga deste navegador o token de acesso, a biblioteca, as regras e o histórico de respostas, as respostas rápidas e as preferências. Não dá para desfazer (exporte um backup antes, se quiser).</p>
          <div className="row gap end">
            <button className="btn ghost" onClick={() => setConfirmClear(false)}>Cancelar</button>
            <button className="btn u-danger" onClick={clearAll}>Apagar tudo</button>
          </div>
        </Modal>
      )}
    </>
  )
}
