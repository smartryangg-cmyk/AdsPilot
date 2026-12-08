// Tema (claro / escuro / sistema) e cor de destaque.
// Usa o mesmo mecanismo de src/styles.css (variáveis CSS em :root): aqui elas são definidas
// no style do <html>, que vence a folha de estilos. No modo "sistema" as variáveis de cor
// ficam a cargo do @media (prefers-color-scheme) de styles.css.
export const THEME_KEY = 'adspilot.theme'
export const DEFAULT_ACCENT = '#2f6bff'
export const defaultTheme = { mode: 'system', accent: DEFAULT_ACCENT }
export const ACCENTS = [
  ['#2f6bff', 'Azul'], ['#7b5cff', 'Violeta'], ['#0f9d8a', 'Verde-água'], ['#1a8f5a', 'Verde'],
  ['#e8590c', 'Laranja'], ['#d6336c', 'Rosa'], ['#495057', 'Grafite'],
]

// cópia dos valores de src/styles.css (:root e @media dark)
const LIGHT = {
  '--bg': '#f5f6f8', '--panel': '#ffffff', '--side': '#10151f', '--side-2': '#1b2230', '--ink': '#18202c', '--muted': '#687385',
  '--line': '#e3e6eb', '--brand-soft': '#e8efff', '--ok': '#1a8f5a', '--ok-soft': '#e3f5ec', '--warn': '#b26b00', '--warn-soft': '#fff3dc',
  '--bad': '#c8322b', '--bad-soft': '#fde8e6',
}
const DARK = {
  '--bg': '#0d1117', '--panel': '#151b24', '--side': '#0a0e14', '--side-2': '#161d28', '--ink': '#e6e9ef', '--muted': '#8b95a5',
  '--line': '#262f3d', '--brand-soft': '#1b2a4a', '--ok-soft': '#12301f', '--warn-soft': '#3a2a0c', '--bad-soft': '#3d1614',
  '--ok': '#4cc38a', '--warn': '#f0b140', '--bad': '#f2716a',
}
const VARS = [...new Set([...Object.keys(LIGHT), ...Object.keys(DARK)])]

export function loadTheme() {
  try {
    const t = JSON.parse(localStorage.getItem(THEME_KEY) || '{}') || {}
    return { mode: ['light', 'dark', 'system'].includes(t.mode) ? t.mode : 'system', accent: /^#[0-9a-f]{6}$/i.test(t.accent || '') ? t.accent : DEFAULT_ACCENT }
  } catch { return { ...defaultTheme } }
}

export function saveTheme(theme) {
  try { localStorage.setItem(THEME_KEY, JSON.stringify(theme)) } catch { /* sem armazenamento */ }
}

export const systemPrefersDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
export const resolvedMode = (theme) => (theme.mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : theme.mode)

let mql = null
/** Aplica na hora no <html>. Pode ser chamado de novo a qualquer momento. */
export function applyTheme(theme = loadTheme()) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const mode = theme.mode || 'system'
  const accent = theme.accent || DEFAULT_ACCENT
  for (const v of VARS) root.style.removeProperty(v)
  if (mode === 'light' || mode === 'dark') {
    for (const [k, v] of Object.entries(mode === 'dark' ? DARK : LIGHT)) root.style.setProperty(k, v)
  }
  const dark = resolvedMode({ mode }) === 'dark'
  root.dataset.theme = mode === 'system' ? 'system' : mode
  root.dataset.scheme = dark ? 'dark' : 'light'
  root.style.colorScheme = mode === 'system' ? 'light dark' : mode
  if (accent.toLowerCase() !== DEFAULT_ACCENT) {
    root.style.setProperty('--brand', accent)
    root.style.setProperty('--brand-soft', `color-mix(in srgb, ${accent} ${dark ? 26 : 13}%, var(--panel))`)
  } else root.style.removeProperty('--brand')
  // no modo sistema, acompanha a troca do sistema (para recalcular a cor suave do destaque)
  if (typeof matchMedia === 'function') {
    if (!mql) {
      mql = matchMedia('(prefers-color-scheme: dark)')
      mql.addEventListener?.('change', () => { const t = loadTheme(); if (t.mode === 'system') applyTheme(t) })
    }
  }
}
