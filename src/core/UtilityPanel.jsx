// Painel lateral de utilitários: liga/desliga, configura, reordena e mostra a configuração do fluxo.
import React, { useMemo, useState } from 'react'
import { defaultConfig, defaultFlow, validateConfig } from './runner.js'
import { parseLines } from './listInput.js'
import './panel.css'

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export const emptyPanelState = { enabled: [], hidden: [], order: [], cfg: {}, flow: { ...defaultFlow }, collapsed: false }

export function orderedUtilities(utilities, state) {
  const byId = new Map(utilities.map((u) => [u.id, u]))
  return [...state.order.filter((id) => byId.has(id)), ...utilities.map((u) => u.id).filter((id) => !state.order.includes(id))].map((id) => byId.get(id))
}
export const rawConfigOf = (util, state) => ({ ...defaultConfig(util), ...(state.cfg[util.id] || {}) })
export function parseMoney(v) {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (t === '') return ''
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isNaN(n) ? v : n
}
// configuração pronta para validar e rodar: dinheiro digitado ("1.500,00") vira número
export function configOf(util, state) {
  const cfg = rawConfigOf(util, state)
  for (const f of util.fields || []) if (f.type === 'money') cfg[f.id] = parseMoney(cfg[f.id])
  return cfg
}
// utilitários ligados e visíveis, de cima para baixo
export const activeSteps = (utilities, state) =>
  orderedUtilities(utilities, state).filter((u) => state.enabled.includes(u.id) && !state.hidden.includes(u.id)).map((util) => ({ util, cfg: configOf(util, state) }))

export function Field({ field, value, onChange, error }) {
  const f = field
  const id = `f-${f.id}`
  let control
  if (f.type === 'textarea') control = <textarea id={id} className="input" rows={3} value={value ?? ''} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
  else if (f.type === 'number') control = <input id={id} className="input" type="number" step="any" min={f.min} max={f.max} value={value ?? ''} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
  else if (f.type === 'money') control = (
    <input id={id} className="input" inputMode="decimal" value={value ?? ''} placeholder={f.placeholder || '0,00'}
      onChange={(e) => { const t = e.target.value.replace(/[^\d.,-]/g, ''); onChange(t) }}
      />
  )
  else if (f.type === 'select') control = (
    <select id={id} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      {(f.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
  else if (f.type === 'checkbox') return (
    <div className="p-field">
      <label className="p-check"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> <span>{f.label}</span></label>
      {f.help && <small className="muted">{f.help}</small>}
    </div>
  )
  else if (f.type === 'list') {
    const v = { text: '', order: 'seq', onEnd: 'skip', ...(value || {}) }
    const n = parseLines(v.text).length
    control = (
      <>
        <textarea id={id} className="input mono" rows={4} value={v.text} placeholder={f.placeholder || 'Um valor por linha'} onChange={(e) => onChange({ ...v, text: e.target.value })} />
        <div className="p-inline">
          <small className="muted">{n} linha(s) válida(s){f.listHelp ? ` · ${f.listHelp}` : ''}</small>
        </div>
        <div className="p-inline">
          <select className="input sm" value={v.order} onChange={(e) => onChange({ ...v, order: e.target.value })} aria-label="Ordem de distribuição">
            <option value="seq">Em sequência</option>
            <option value="random">Aleatório</option>
          </select>
          <select className="input sm" value={v.onEnd} onChange={(e) => onChange({ ...v, onEnd: e.target.value })} aria-label="Quando a lista acabar">
            <option value="skip">Acabou a lista: pular</option>
            <option value="loop">Acabou a lista: voltar ao início</option>
          </select>
        </div>
      </>
    )
  } else if (f.type === 'scope') {
    const v = { mode: 'all', text: '', except: '', ...(value || {}) }
    const what = f.scopeLabel || 'itens'
    control = (
      <>
        <div className="p-seg" role="radiogroup" aria-label={`Quais ${what}`}>
          {[['all', 'Todos'], ['id', 'Por ID'], ['name', 'Por nome']].map(([m, l]) => (
            <button key={m} type="button" role="radio" aria-checked={v.mode === m} className={v.mode === m ? 'on' : ''} onClick={() => onChange({ ...v, mode: m })}>{l}</button>
          ))}
        </div>
        {v.mode !== 'all' && <textarea className="input mono" rows={3} value={v.text} placeholder={v.mode === 'id' ? 'Um ID por linha (aceita "ID | Nome")' : 'Uma palavra-chave por linha (correspondência parcial)'} onChange={(e) => onChange({ ...v, text: e.target.value })} />}
        {v.mode === 'all' && <small className="p-warn">Vale para todos os {what} de cada linha selecionada.</small>}
        <textarea className="input mono" rows={2} value={v.except} placeholder={`Exceções: IDs ou nomes de ${what} que nunca entram`} onChange={(e) => onChange({ ...v, except: e.target.value })} />
      </>
    )
  } else control = <input id={id} className="input" value={value ?? ''} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />

  return (
    <div className={`p-field ${error ? 'err' : ''}`}>
      <label htmlFor={id}>{f.label}{f.required && <b aria-hidden> *</b>}</label>
      {control}
      {f.help && <small className="muted">{f.help}</small>}
      {error && <small className="p-err" role="alert">{error}</small>}
    </div>
  )
}

function Guide({ text }) {
  // markdown bem simples: parágrafos, listas com "- " e **negrito**
  const bold = (s) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p))
  const blocks = String(text || '').trim().split(/\n\s*\n/)
  return (
    <div className="p-guide">
      {blocks.map((b, i) => {
        const lines = b.split('\n')
        return lines.every((l) => /^\s*[-*] /.test(l))
          ? <ul key={i}>{lines.map((l, j) => <li key={j}>{bold(l.replace(/^\s*[-*] /, ''))}</li>)}</ul>
          : <p key={i}>{bold(b)}</p>
      })}
    </div>
  )
}

export default function UtilityPanel({ utilities, state, setState, disabled, onClose }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null) // id do cartão com a configuração aberta
  const [info, setInfo] = useState(null)
  const [view, setView] = useState('list') // list | manage | flow
  const ordered = useMemo(() => orderedUtilities(utilities, state), [utilities, state])
  const visible = ordered.filter((u) => !state.hidden.includes(u.id) && (!q || norm(`${u.title} ${u.description} ${u.group || ''}`).includes(norm(q))))
  const patch = (p) => setState({ ...state, ...p })
  const toggleIn = (key, id) => patch({ [key]: state[key].includes(id) ? state[key].filter((x) => x !== id) : [...state[key], id] })
  const setCfg = (util, fieldId, value) => patch({ cfg: { ...state.cfg, [util.id]: { ...rawConfigOf(util, state), [fieldId]: value } } })
  const move = (id, delta) => {
    const ids = ordered.map((u) => u.id)
    const vis = ids.filter((x) => !state.hidden.includes(x))
    const target = vis[vis.indexOf(id) + delta]
    if (!target) return
    const a = ids.indexOf(id); const b = ids.indexOf(target)
    ;[ids[a], ids[b]] = [ids[b], ids[a]]
    patch({ order: ids })
  }
  const onCount = state.enabled.filter((id) => !state.hidden.includes(id) && utilities.some((u) => u.id === id)).length
  const flow = { ...defaultFlow, ...(state.flow || {}) }
  const setFlow = (p) => patch({ flow: { ...flow, ...p } })

  return (
    <aside className="p-panel" aria-label="Utilitários">
      <div className="p-head">
        <strong>Utilitários <small className="muted">{onCount} ligado(s)</small></strong>
        <div className="row gap">
          <button className={`btn ghost xs ${view === 'manage' ? 'on' : ''}`} onClick={() => setView(view === 'manage' ? 'list' : 'manage')} title="Mostrar ou ocultar utilitários">Gerenciar</button>
          <button className={`btn ghost xs ${view === 'flow' ? 'on' : ''}`} onClick={() => setView(view === 'flow' ? 'list' : 'flow')} title="Configuração do fluxo de execução">Fluxo</button>
          {onClose && <button className="btn ghost xs" onClick={onClose} aria-label="Fechar painel">✕</button>}
        </div>
      </div>

      {view === 'flow' && (
        <div className="p-body">
          <label className="p-check"><input type="checkbox" checked={flow.useDefaults !== false} onChange={(e) => setFlow({ useDefaults: e.target.checked })} /> <span>Manter padrões do fluxo</span></label>
          {[['delay', 'Intervalo entre utilitários e tentativas (ms)', 0, 60000], ['retry', 'Novas tentativas após falhar', 0, 5], ['timeout', 'Tempo máximo por utilitário em uma linha (ms)', 1000, 300000], ['threads', 'Linhas em paralelo', 1, 10]].map(([k, label, min, max]) => (
            <div className="p-field" key={k}>
              <label htmlFor={`flow-${k}`}>{label}</label>
              <input id={`flow-${k}`} className="input" type="number" min={min} max={max} disabled={flow.useDefaults !== false} value={flow.useDefaults !== false ? defaultFlow[k] : flow[k]} onChange={(e) => setFlow({ [k]: Math.max(min, Math.min(max, Number(e.target.value) || min)) })} />
            </div>
          ))}
          <label className="p-check"><input type="checkbox" checked={!!flow.stopOnError} onChange={(e) => setFlow({ stopOnError: e.target.checked })} /> <span>Parar tudo no primeiro erro</span></label>
          <small className="muted">Com vários utilitários ligados, eles rodam de cima para baixo em cada linha.</small>
          <button className="btn sm" onClick={() => setView('list')}>Concluir</button>
        </div>
      )}

      {view === 'manage' && (
        <div className="p-body">
          <div className="row gap">
            <button className="btn ghost xs" onClick={() => patch({ hidden: [] })}>Mostrar todos</button>
            <button className="btn ghost xs" onClick={() => patch({ hidden: utilities.map((u) => u.id), enabled: [] })}>Ocultar todos</button>
          </div>
          <ul className="p-manage">
            {ordered.map((u) => (
              <li key={u.id}>
                <label className="p-check"><input type="checkbox" checked={!state.hidden.includes(u.id)}
                  onChange={() => patch(state.hidden.includes(u.id) ? { hidden: state.hidden.filter((x) => x !== u.id) } : { hidden: [...state.hidden, u.id], enabled: state.enabled.filter((x) => x !== u.id) })} />
                  <span>{u.title}{u.group && <small className="muted"> · {u.group}</small>}</span></label>
              </li>
            ))}
          </ul>
          <small className="muted">Ocultar um utilitário também o desliga.</small>
          <button className="btn sm" onClick={() => setView('list')}>Concluir</button>
        </div>
      )}

      {view === 'list' && (
        <>
          <div className="p-search"><input className="input" placeholder="Buscar utilitário" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar utilitário" /></div>
          <div className="p-body p-cards">
            {visible.map((u) => {
              const on = state.enabled.includes(u.id)
              const cfg = configOf(u, state)
              const raw = rawConfigOf(u, state)
              const errors = validateConfig(u, cfg)
              const invalid = on && Object.keys(errors).length > 0
              const hasFields = (u.fields || []).length > 0
              const isOpen = open === u.id
              return (
                <section key={u.id} className={`p-card ${on ? 'on' : ''} ${invalid ? 'invalid' : ''}`} data-util={u.id}>
                  <div className="p-card-head">
                    <button className={`switch ${on ? 'on' : ''}`} disabled={disabled} role="switch" aria-checked={on} aria-label={`Ligar ${u.title}`}
                      onClick={() => { toggleIn('enabled', u.id); if (!on && hasFields) setOpen(u.id) }}><i /></button>
                    <div className="p-card-title" onClick={() => hasFields && setOpen(isOpen ? null : u.id)}>
                      <strong>{u.title}{u.danger && <span className="p-danger" title="Difícil de desfazer">!</span>}</strong>
                      <small className="muted">{u.description}</small>
                    </div>
                    <div className="p-card-actions">
                      {!q && <><button className="btn ghost xs" onClick={() => move(u.id, -1)} aria-label="Subir">↑</button><button className="btn ghost xs" onClick={() => move(u.id, 1)} aria-label="Descer">↓</button></>}
                      {u.guide && <button className={`btn ghost xs ${info === u.id ? 'on' : ''}`} onClick={() => setInfo(info === u.id ? null : u.id)} aria-label={`Guia de ${u.title}`}>i</button>}
                      {hasFields && <button className={`btn ghost xs ${isOpen ? 'on' : ''}`} onClick={() => setOpen(isOpen ? null : u.id)} aria-label={`Configurar ${u.title}`}>⚙</button>}
                    </div>
                  </div>
                  {info === u.id && <Guide text={u.guide} />}
                  {invalid && !isOpen && <small className="p-err">Configuração incompleta: {Object.values(errors)[0]}</small>}
                  {isOpen && (
                    <div className="p-fields">
                      {u.fields.filter((f) => !f.showIf || f.showIf(cfg)).map((f) => (
                        <Field key={f.id} field={f} value={raw[f.id]} error={on ? errors[f.id] : null} onChange={(v) => setCfg(u, f.id, v)} />
                      ))}
                    </div>
                  )}
                </section>
              )
            })}
            {!visible.length && <div className="empty">{q ? 'Nenhum utilitário com esse nome.' : 'Todos os utilitários estão ocultos. Use Gerenciar.'}</div>}
          </div>
        </>
      )}
    </aside>
  )
}
