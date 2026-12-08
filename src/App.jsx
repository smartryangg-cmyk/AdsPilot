import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createClient, loadSettings, saveSettings } from './api.js'
import Overview from './pages/Overview.jsx'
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
import Coverage from './pages/Coverage.jsx'
import ManagerScreen from './core/ManagerScreen.jsx'
import { resources, resourceById, tabsOf } from './resources/index.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

// telas fixas; os recursos (src/resources) entram sozinhos pelo campo `nav`
const STATIC_NAV = [
  ['Geral', 'overview', 'Visão geral', '◎', 0],
  ['Anúncios', 'campaigns', 'Campanhas', '▶', 20],
  ['Anúncios', 'pixels', 'Pixels', '◉', 30],
  ['Business', 'bms', 'Business Managers', '▦', 10],
  ['Páginas', 'pages', 'Minhas páginas', '⚑', 10],
  ['Páginas', 'inbox', 'Mensagens', '✉', 30],
  ['Páginas', 'autoreply', 'Resposta automática', '↺', 40],
  ['Conteúdo', 'publisher', 'Publicar em páginas', '✎', 10],
  ['Conteúdo', 'library', 'Biblioteca', '❏', 30],
  ['Utilitários', 'text', 'Processar texto', '¶', 10],
  ['Utilitários', 'uid', 'Extrair IDs', '#', 20],
  ['', 'coverage', 'Cobertura', '☑', 10],
  ['', 'settings', 'Configurações', '⚙', 20],
]
const STATIC_VIEWS = {
  overview: Overview, campaigns: Campaigns, pixels: Pixels, bms: Businesses,
  pages: Pages, inbox: Inbox, autoreply: AutoReply, publisher: Publisher, library: Library,
  text: TextTools, uid: UidLookup, settings: Settings, coverage: Coverage,
}
// um recurso com o mesmo id de uma tela fixa toma o lugar dela
const GROUPS = ['Geral', 'Anúncios', 'Business', 'Páginas', 'Conteúdo', 'Utilitários', '']
const NAV = GROUPS.map((group) => ({
  group,
  items: [
    ...STATIC_NAV.filter((n) => n[0] === group && !resources.some((r) => r.nav && (r.id === n[1] || r.replaces === n[1]))).map(([, id, label, icon, order]) => ({ id, label, icon, order })),
    ...resources.filter((r) => r.nav && (r.nav.group || '') === group).map((r) => ({ id: r.id, label: r.nav.label, icon: r.nav.icon, order: r.nav.order ?? 50 })),
  ].sort((a, b) => a.order - b.order),
})).filter((g) => g.items.length)

const routeFromHash = () => (location.hash.replace('#/', '').split('?')[0] || 'overview')

export default function App() {
  const [settings, setSettingsState] = useState(loadSettings)
  const [route, setRoute] = useState(routeFromHash)
  const [toasts, setToasts] = useState([])
  const [menuOpen, setMenuOpen] = useState(false)

  const navGuard = useRef(null) // uma tela com execução ativa pode segurar a troca de rota
  const routeRef = useRef(route)
  routeRef.current = route
  useEffect(() => {
    const on = () => {
      const to = routeFromHash()
      if (to !== routeRef.current && navGuard.current && navGuard.current(to) === false) {
        history.replaceState(null, '', `#/${routeRef.current}`)
        return
      }
      setRoute(to); setMenuOpen(false)
    }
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

  const resource = resourceById[route]
  const View = STATIC_VIEWS[route] || Overview
  const tabs = resource ? tabsOf(resource) : []
  const navActive = resource?.nav ? route : tabs.find((t) => t.nav)?.id || route
  const needsToken = !settings.demo && !settings.token

  return (
    <Ctx.Provider value={{ api, settings, setSettings, toast, go, navGuard }}>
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
                {g.items.map(({ id, label, icon }) => (
                  <a key={id} href={`#/${id}`} className={navActive === id ? 'active' : ''} aria-current={navActive === id ? 'page' : undefined}>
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
          ) : resource ? (
            <ManagerScreen key={route + (settings.demo ? 'd' : 'l')} resource={resource}
              tabs={tabs.length > 1 && <nav className="m-tabs">{tabs.map((t) => <a key={t.id} href={`#/${t.id}`} className={t.id === route ? 'active' : ''}>{t.tabLabel || t.title}</a>)}</nav>} />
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
