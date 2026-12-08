import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { createClient, loadSettings, saveSettings } from './api.js'
import Overview from './pages/Overview.jsx'
import Accounts from './pages/Accounts.jsx'
import Campaigns from './pages/Campaigns.jsx'
import Pixels from './pages/Pixels.jsx'
import Businesses from './pages/Businesses.jsx'
import Pages from './pages/Pages.jsx'
import Publisher from './pages/Publisher.jsx'
import Library from './pages/Library.jsx'
import Inbox from './pages/Inbox.jsx'
import AutoReply from './pages/AutoReply.jsx'
import TextTools from './pages/TextTools.jsx'
import UidLookup from './pages/UidLookup.jsx'
import Settings from './pages/Settings.jsx'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const NAV = [
  { group: 'Geral', items: [['overview', 'Visão geral', '◎']] },
  { group: 'Anúncios', items: [['accounts', 'Contas de anúncio', '▤'], ['campaigns', 'Campanhas', '▶'], ['pixels', 'Pixels', '◉']] },
  { group: 'Business', items: [['bms', 'Business Managers', '▦']] },
  { group: 'Páginas', items: [['pages', 'Minhas páginas', '⚑'], ['inbox', 'Mensagens', '✉'], ['autoreply', 'Resposta automática', '↺']] },
  { group: 'Conteúdo', items: [['publisher', 'Publicar em páginas', '✎'], ['library', 'Biblioteca', '❏']] },
  { group: 'Utilitários', items: [['text', 'Processar texto', '¶'], ['uid', 'Extrair IDs', '#']] },
  { group: '', items: [['settings', 'Configurações', '⚙']] },
]

const VIEWS = {
  overview: Overview, accounts: Accounts, campaigns: Campaigns, pixels: Pixels, bms: Businesses,
  pages: Pages, inbox: Inbox, autoreply: AutoReply, publisher: Publisher, library: Library,
  text: TextTools, uid: UidLookup, settings: Settings,
}

const routeFromHash = () => (location.hash.replace('#/', '').split('?')[0] || 'overview')

export default function App() {
  const [settings, setSettingsState] = useState(loadSettings)
  const [route, setRoute] = useState(routeFromHash)
  const [toasts, setToasts] = useState([])
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const on = () => { setRoute(routeFromHash()); setMenuOpen(false) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  const api = useMemo(() => createClient(settings), [settings])
  const setSettings = (s) => { saveSettings(s); setSettingsState(s) }
  const toast = (msg, tone = 'ok') => {
    const id = Math.random()
    setToasts((t) => [...t, { id, msg, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }
  const go = (r) => { location.hash = `#/${r}` }

  const View = VIEWS[route] || Overview
  const needsToken = !settings.demo && !settings.token

  return (
    <Ctx.Provider value={{ api, settings, setSettings, toast, go }}>
      <div className={`shell ${menuOpen ? 'menu-open' : ''}`}>
        <aside className="side">
          <div className="brand">
            <span className="logo">A</span>
            <div>
              <strong>AdsPilot</strong>
              <small>painel do gestor</small>
            </div>
          </div>
          <nav>
            {NAV.map((g, i) => (
              <div key={i} className="navgroup">
                {g.group && <span className="navlabel">{g.group}</span>}
                {g.items.map(([id, label, icon]) => (
                  <a key={id} href={`#/${id}`} className={route === id ? 'active' : ''}>
                    <span className="ico">{icon}</span>{label}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <div className="side-foot">
            {settings.demo ? <span className="badge warn">Modo demonstração</span> : <span className="badge ok">Conectado à API</span>}
          </div>
        </aside>
        <main className="main">
          <button className="btn ghost menu-btn" onClick={() => setMenuOpen((v) => !v)}>☰ Menu</button>
          {settings.demo && route !== 'settings' && (
            <div className="alert warn slim">
              Você está vendo dados fictícios. Para usar suas contas reais, cole um token de acesso em <a href="#/settings">Configurações</a>.
            </div>
          )}
          {needsToken && route !== 'settings' ? (
            <div className="alert bad">Falta o token de acesso. Abra <a href="#/settings">Configurações</a>.</div>
          ) : (
            <View key={route + (settings.demo ? 'd' : 'l')} />
          )}
        </main>
        <div className="toasts">
          {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.msg}</div>)}
        </div>
      </div>
    </Ctx.Provider>
  )
}
