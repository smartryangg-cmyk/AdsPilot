import React, { useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { PageHead, copy } from '../components/ui.jsx'
import {
  OPERATIONS, PATTERNS, addAffix, chunk, column, compareLists, countMatches, excludeList, extract, filterLines,
  findReplace, joinLines, joinWith, splitBy, splitLines, swapFields, textStats, zipLines,
} from '../tools/text.js'
import { downloadText } from '../tools/download.js'
import './pages.css'

const TOOLS = [
  ['affix', 'Prefixo e sufixo'],
  ['replace', 'Localizar e substituir'],
  ['filter', 'Filtrar linhas'],
  ['extract', 'Extrair por padrão'],
  ['column', 'Coluna / campos'],
  ['join', 'Juntar / separar'],
  ['compare', 'Comparar listas'],
  ['zip', 'Unir duas listas'],
  ['exclude', 'Remover lista'],
]

const Stats = ({ text }) => {
  const s = textStats(text)
  return (
    <div className="u-stats">
      <span className="u-stat"><b>{s.lines}</b> linhas</span>
      <span className="u-stat"><b>{s.filled}</b> preenchidas</span>
      <span className="u-stat"><b>{s.unique}</b> únicas</span>
      <span className="u-stat"><b>{s.chars}</b> caracteres</span>
    </div>
  )
}

export default function TextTools() {
  const { toast } = useApp()
  const [input, setInput] = useState('')
  const [output, setOutput] = useState(null) // null = ainda sem resultado
  const [history, setHistory] = useState([]) // resultados anteriores, para desfazer
  const [steps, setSteps] = useState([]) // nomes das operações encadeadas
  const [tool, setTool] = useState('affix')
  const [ic, setIc] = useState(false) // ignorar maiúsculas/minúsculas nas operações rápidas
  const [p, setP] = useState({
    prefix: '', suffix: '', find: '', repl: '', regex: false, ricase: false,
    keys: '', match: 'any', fcase: true, fregex: false, kind: 'emails', unique: true, custom: '',
    delim: ';', pos: 1, swapA: 1, swapB: 2, sep: ', ', other: '', glue: '|', excl: '', size: 100,
  })
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const source = output ?? input
  const hasSource = output !== null || input !== ''

  // aplica sobre o resultado (encadeia); se não houver resultado ainda, sobre a entrada
  function apply(label, fn) {
    if (!hasSource) { toast('Cole algum texto na entrada', 'bad'); return }
    let next
    try { next = fn(source) } catch (e) { toast(e.message, 'bad'); return }
    setHistory((h) => [...h.slice(-29), output])
    setSteps((s) => [...s.slice(-29), label])
    setOutput(next)
    if (next === '') toast(`${label}: nenhuma linha no resultado`, 'bad')
  }
  const clean = (t) => t
  const out = output ?? ''
  const undo = () => { setOutput(history[history.length - 1] ?? null); setHistory((h) => h.slice(0, -1)); setSteps((s) => s.slice(0, -1)) }
  const restart = () => { setOutput(null); setHistory([]); setSteps([]) }
  const L = (t) => splitLines(clean(t))

  const cmp = useMemo(() => (tool === 'compare' && p.other ? compareLists(L(source), splitLines(p.other), { ignoreCase: ic }) : null), [tool, source, p.other, ic])
  const matches = tool === 'replace' ? countMatches(clean(source), p.find, { regex: p.regex, ignoreCase: p.ricase }) : 0
  const blocks = useMemo(() => chunk(L(source), p.size), [source, p.size])

  return (
    <>
      <PageHead title="Processar texto" sub="Limpe, ordene, filtre, extraia e divida listas (IDs, links, e-mails, palavras-chave). Tudo roda neste navegador." />
      <div className="grid2">
        <section className="card">
          <div className="card-head"><h3>Entrada</h3><button className="btn ghost sm" disabled={!input && output === null} onClick={() => { setInput(''); restart() }}>Limpar tudo</button></div>
          <textarea className="input mono u-nowrap-area" wrap="off" rows={11} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Cole sua lista aqui, uma por linha" aria-label="Entrada" />
          <Stats text={input} />

          <div className="row between wrap">
            <strong className="small">Operações rápidas</strong>
            <label className="u-check"><input type="checkbox" checked={ic} onChange={(e) => setIc(e.target.checked)} /> Ignorar maiúsculas/minúsculas</label>
          </div>
          <div className="ops">
            {OPERATIONS.map((o) => <button key={o.id} className="btn ghost sm" onClick={() => apply(o.label, (t) => o.run(clean(t), { ignoreCase: ic }))}>{o.label}</button>)}
          </div>

          <div className="u-tabs" role="tablist">
            {TOOLS.map(([id, label]) => <button key={id} role="tab" aria-selected={tool === id} className={tool === id ? 'on' : ''} onClick={() => setTool(id)}>{label}</button>)}
          </div>
          <div className="u-params" data-tool={tool}>
            {tool === 'affix' && (<>
              <div className="row gap">
                <input className="input sm" placeholder="prefixo" value={p.prefix} onChange={set('prefix')} />
                <input className="input sm" placeholder="sufixo" value={p.suffix} onChange={set('suffix')} />
              </div>
              <div className="row gap"><button className="btn sm" onClick={() => apply('Prefixo/sufixo', (t) => joinLines(addAffix(L(t), p.prefix, p.suffix)))}>Adicionar em cada linha</button><span className="u-hint">Linhas vazias ficam como estão.</span></div>
            </>)}

            {tool === 'replace' && (<>
              <div className="row gap">
                <input className="input sm" placeholder="localizar" value={p.find} onChange={set('find')} />
                <input className="input sm" placeholder="substituir por" value={p.repl} onChange={set('repl')} />
              </div>
              <div className="row gap">
                <label className="u-check"><input type="checkbox" checked={p.regex} onChange={set('regex')} /> Expressão regular</label>
                <label className="u-check"><input type="checkbox" checked={p.ricase} onChange={set('ricase')} /> Ignorar maiúsculas/minúsculas</label>
                <span className="u-count">{p.find ? `${matches} ocorrência(s)` : ''}</span>
              </div>
              <div className="row gap"><button className="btn sm" disabled={!p.find} onClick={() => apply('Substituir', (t) => findReplace(clean(t), p.find, p.repl, { regex: p.regex, ignoreCase: p.ricase }))}>Substituir</button>
                {p.regex && <span className="u-hint">Na substituição, use $1, $2… para os grupos.</span>}</div>
            </>)}

            {tool === 'filter' && (<>
              <input className="input sm" placeholder="palavras-chave separadas por vírgula" value={p.keys} onChange={set('keys')} />
              <div className="row gap">
                <div className="u-seg">
                  <button className={p.match === 'any' ? 'on' : ''} onClick={() => setP({ ...p, match: 'any' })}>Qualquer uma</button>
                  <button className={p.match === 'all' ? 'on' : ''} onClick={() => setP({ ...p, match: 'all' })}>Todas</button>
                </div>
                <label className="u-check"><input type="checkbox" checked={p.fcase} onChange={set('fcase')} /> Ignorar maiúsculas/minúsculas</label>
                <label className="u-check"><input type="checkbox" checked={p.fregex} onChange={set('fregex')} /> Regex</label>
              </div>
              <div className="row gap">
                <button className="btn sm" disabled={!p.keys.trim()} onClick={() => apply('Manter linhas', (t) => joinLines(filterLines(L(t), p.keys, { mode: 'keep', match: p.match, ignoreCase: p.fcase, regex: p.fregex })))}>Manter linhas que contêm</button>
                <button className="btn ghost sm" disabled={!p.keys.trim()} onClick={() => apply('Remover linhas', (t) => joinLines(filterLines(L(t), p.keys, { mode: 'remove', match: p.match, ignoreCase: p.fcase, regex: p.fregex })))}>Remover linhas que contêm</button>
              </div>
            </>)}

            {tool === 'extract' && (<>
              <div className="row gap">
                <select className="input sm" value={p.kind} onChange={set('kind')} aria-label="Padrão">
                  {Object.entries(PATTERNS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  <option value="custom">Expressão regular própria</option>
                </select>
                {p.kind === 'custom' && <input className="input sm mono" placeholder="ex.: pedido #(\d+)" value={p.custom} onChange={set('custom')} />}
              </div>
              <div className="row gap">
                <label className="u-check"><input type="checkbox" checked={p.unique} onChange={set('unique')} /> Sem repetir</label>
                <button className="btn sm" onClick={() => apply(`Extrair ${PATTERNS[p.kind]?.label || 'padrão'}`, (t) => joinLines(extract(clean(t), p.kind, { unique: p.unique, custom: p.custom })))}>Extrair</button>
              </div>
            </>)}

            {tool === 'column' && (<>
              <div className="row gap">
                <span className="small">Separador</span><input className="input sm w-80" value={p.delim} onChange={set('delim')} aria-label="Separador" />
                <span className="small">Coluna</span><input className="input sm w-80" type="number" value={p.pos} onChange={set('pos')} aria-label="Coluna" />
                <button className="btn sm" onClick={() => apply(`Coluna ${p.pos}`, (t) => joinLines(column(L(t), p.delim, p.pos)))}>Pegar coluna</button>
              </div>
              <div className="row gap">
                <span className="small">Trocar campos</span>
                <input className="input sm w-80" type="number" min="1" value={p.swapA} onChange={set('swapA')} aria-label="Campo A" />
                <span className="small">e</span>
                <input className="input sm w-80" type="number" min="1" value={p.swapB} onChange={set('swapB')} aria-label="Campo B" />
                <button className="btn ghost sm" onClick={() => apply('Trocar campos', (t) => joinLines(swapFields(L(t), p.delim, p.swapA, p.swapB)))}>Trocar</button>
              </div>
              <p className="u-hint">Posições começam em 1; −1 é a última coluna. Use \t para tabulação.</p>
            </>)}

            {tool === 'join' && (<>
              <div className="row gap"><span className="small">Separador</span><input className="input sm" value={p.sep} onChange={set('sep')} aria-label="Separador de junção" /></div>
              <div className="row gap">
                <button className="btn sm" onClick={() => apply('Juntar linhas', (t) => joinWith(L(t), p.sep))}>Juntar linhas com o separador</button>
                <button className="btn ghost sm" disabled={!p.sep} onClick={() => apply('Separar', (t) => joinLines(splitBy(clean(t), p.sep)))}>Separar pelo separador</button>
              </div>
              <p className="u-hint">Ex.: “, ” junta em uma linha; “,” separa uma linha em várias. Use \t ou \n se precisar.</p>
            </>)}

            {(tool === 'compare' || tool === 'zip' || tool === 'exclude') && (
              <textarea className="input mono u-nowrap-area" wrap="off" rows={5} value={tool === 'exclude' ? p.excl : p.other} onChange={tool === 'exclude' ? set('excl') : set('other')}
                placeholder={tool === 'exclude' ? 'Linhas a remover (uma por linha)' : 'Lista B (uma por linha)'} aria-label={tool === 'exclude' ? 'Lista de exclusão' : 'Lista B'} />
            )}
            {tool === 'compare' && (<>
              <p className="u-hint">A lista A é o resultado atual (ou a entrada). {ic ? 'Ignorando maiúsculas/minúsculas.' : ''}</p>
              <div className="row gap wrap">
                <button className="btn sm" disabled={!cmp} onClick={() => apply('Só em A', () => joinLines(cmp.onlyA))}>Só em A{cmp ? ` (${cmp.onlyA.length})` : ''}</button>
                <button className="btn ghost sm" disabled={!cmp} onClick={() => apply('Só em B', () => joinLines(cmp.onlyB))}>Só em B{cmp ? ` (${cmp.onlyB.length})` : ''}</button>
                <button className="btn ghost sm" disabled={!cmp} onClick={() => apply('Em ambas', () => joinLines(cmp.both))}>Em ambas{cmp ? ` (${cmp.both.length})` : ''}</button>
                <button className="btn ghost sm" disabled={!cmp} onClick={() => apply('A + B', () => joinLines(cmp.union))}>Juntar A + B{cmp ? ` (${cmp.union.length})` : ''}</button>
              </div>
            </>)}
            {tool === 'zip' && (
              <div className="row gap">
                <span className="small">Ligação</span><input className="input sm w-80" value={p.glue} onChange={set('glue')} aria-label="Texto de ligação" />
                <button className="btn sm" disabled={!p.other.trim()} onClick={() => apply('Unir A e B', (t) => joinLines(zipLines(L(t), splitLines(p.other), p.glue)))}>Unir linha a linha</button>
                {p.other.trim() && L(source).length !== splitLines(p.other).length && <span className="u-err">As listas têm tamanhos diferentes ({L(source).length} × {splitLines(p.other).length})</span>}
              </div>
            )}
            {tool === 'exclude' && (
              <div className="row gap">
                <button className="btn sm" disabled={!p.excl.trim()} onClick={() => apply('Remover lista', (t) => joinLines(excludeList(L(t), splitLines(p.excl), { ignoreCase: ic })))}>Remover estas linhas</button>
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Resultado</h3>
            <div className="row gap wrap end">
              <button className="btn ghost sm" onClick={undo} disabled={!steps.length}>Desfazer</button>
              <button className="btn ghost sm" onClick={() => { setInput(out); restart() }} disabled={output === null}>Usar como entrada</button>
              <button className="btn ghost sm" onClick={restart} disabled={output === null}>Recomeçar da entrada</button>
            </div>
          </div>
          {steps.length > 0 && <p className="u-hint" data-testid="steps">Passos: {steps.join(' → ')}</p>}
          <textarea className="input mono u-nowrap-area" wrap="off" rows={14} value={out} readOnly placeholder="O resultado aparece aqui (cada operação age sobre o resultado anterior)" aria-label="Resultado" />
          <div className="row between wrap">
            <Stats text={out} />
            <div className="row gap">
              <button className="btn ghost sm" onClick={() => downloadText('resultado.txt', out)} disabled={!out}>Baixar .txt</button>
              <button className="btn sm" onClick={() => copy(out, toast)} disabled={!out}>Copiar</button>
            </div>
          </div>
          <hr />
          <div className="row gap wrap">
            <strong className="small">Dividir em blocos de</strong>
            <input className="input sm w-80" type="number" min="1" value={p.size} onChange={set('size')} aria-label="Linhas por bloco" />
            <span className="small">linhas → {blocks.length} bloco(s)</span>
          </div>
          {blocks.length > 1 && (
            <div className="row gap wrap" data-testid="blocks">
              {blocks.slice(0, 40).map((b, i) => (
                <span key={i} className="row gap">
                  <button className="btn ghost xs" onClick={() => copy(joinLines(b), toast)}>Copiar bloco {i + 1}</button>
                  <button className="btn ghost xs" title="Baixar bloco" onClick={() => downloadText(`bloco-${i + 1}.txt`, joinLines(b))}>↓</button>
                </span>
              ))}
              {blocks.length > 40 && <span className="u-hint">+{blocks.length - 40} blocos</span>}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
