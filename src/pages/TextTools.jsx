import React, { useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { PageHead, copy } from '../components/ui.jsx'

const lines = (t) => t.split(/\r?\n/)

const OPS = [
  ['dedupe', 'Remover duplicadas', (t) => [...new Set(lines(t))].join('\n')],
  ['empty', 'Remover linhas vazias', (t) => lines(t).filter((l) => l.trim()).join('\n')],
  ['trim', 'Tirar espaços das pontas', (t) => lines(t).map((l) => l.trim()).join('\n')],
  ['sort', 'Ordenar A→Z', (t) => lines(t).sort((a, b) => a.localeCompare(b, 'pt-BR')).join('\n')],
  ['sortn', 'Ordenar números', (t) => lines(t).sort((a, b) => parseFloat(a) - parseFloat(b)).join('\n')],
  ['reverse', 'Inverter ordem', (t) => lines(t).reverse().join('\n')],
  ['shuffle', 'Embaralhar', (t) => lines(t).map((l) => [Math.random(), l]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('\n')],
  ['upper', 'MAIÚSCULAS', (t) => t.toUpperCase()],
  ['lower', 'minúsculas', (t) => t.toLowerCase()],
  ['number', 'Numerar linhas', (t) => lines(t).map((l, i) => `${i + 1}. ${l}`).join('\n')],
  ['digits', 'Só números de cada linha', (t) => lines(t).map((l) => l.replace(/\D/g, '')).filter(Boolean).join('\n')],
  ['emails', 'Extrair e-mails', (t) => [...new Set(t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || [])].join('\n')],
  ['urls', 'Extrair links', (t) => [...new Set(t.match(/https?:\/\/[^\s"'<>]+/g) || [])].join('\n')],
  ['comma', 'Linhas → vírgulas', (t) => lines(t).filter((l) => l.trim()).join(', ')],
  ['uncomma', 'Vírgulas → linhas', (t) => t.split(/\s*[,;]\s*/).join('\n')],
]

export default function TextTools() {
  const { toast } = useApp()
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [prefix, setPrefix] = useState('')
  const [suffix, setSuffix] = useState('')
  const [find, setFind] = useState('')
  const [repl, setRepl] = useState('')
  const [regex, setRegex] = useState(false)
  const [keep, setKeep] = useState('')
  const [split, setSplit] = useState(100)
  const [compare, setCompare] = useState('')

  const stats = useMemo(() => {
    const ls = lines(input)
    return { lines: input ? ls.length : 0, unique: new Set(ls.filter(Boolean)).size, chars: input.length }
  }, [input])

  // as operações encadeiam: aplicam sobre o resultado, se já houver um
  const apply = (fn) => setOutput(fn(output || input))
  const parts = useMemo(() => {
    const ls = lines(output || input).filter((l) => l.trim())
    const n = Math.max(1, Number(split) || 1)
    const out = []
    for (let i = 0; i < ls.length; i += n) out.push(ls.slice(i, i + n).join('\n'))
    return out
  }, [output, input, split])

  return (
    <>
      <PageHead title="Processar texto" sub="Limpe, ordene, junte e divida listas (IDs, links, e-mails, palavras-chave)" />
      <div className="grid2">
        <section className="card">
          <div className="card-head"><h3>Entrada</h3><small className="muted">{stats.lines} linhas · {stats.unique} únicas · {stats.chars} caracteres</small></div>
          <textarea className="input mono" rows={12} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Cole sua lista aqui, uma por linha" />
          <div className="ops">
            {OPS.map(([id, label, fn]) => <button key={id} className="btn ghost sm" onClick={() => apply(fn)}>{label}</button>)}
          </div>
          <div className="row gap wrap">
            <input className="input sm" placeholder="prefixo" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            <input className="input sm" placeholder="sufixo" value={suffix} onChange={(e) => setSuffix(e.target.value)} />
            <button className="btn ghost sm" onClick={() => apply((t) => lines(t).map((l) => prefix + l + suffix).join('\n'))}>Adicionar em cada linha</button>
          </div>
          <div className="row gap wrap">
            <input className="input sm" placeholder="procurar" value={find} onChange={(e) => setFind(e.target.value)} />
            <input className="input sm" placeholder="trocar por" value={repl} onChange={(e) => setRepl(e.target.value)} />
            <label className="small nowrap"><input type="checkbox" checked={regex} onChange={(e) => setRegex(e.target.checked)} /> regex</label>
            <button className="btn ghost sm" onClick={() => {
              try { apply((t) => t.replace(regex ? new RegExp(find, 'g') : new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), repl)) } catch (e) { toast('Regex inválida', 'bad') }
            }}>Substituir</button>
          </div>
          <div className="row gap wrap">
            <input className="input sm" placeholder="contém…" value={keep} onChange={(e) => setKeep(e.target.value)} />
            <button className="btn ghost sm" onClick={() => apply((t) => lines(t).filter((l) => l.toLowerCase().includes(keep.toLowerCase())).join('\n'))}>Manter linhas que contêm</button>
            <button className="btn ghost sm" onClick={() => apply((t) => lines(t).filter((l) => !l.toLowerCase().includes(keep.toLowerCase())).join('\n'))}>Remover linhas que contêm</button>
          </div>
          <details>
            <summary className="small">Comparar com outra lista</summary>
            <textarea className="input mono" rows={5} value={compare} onChange={(e) => setCompare(e.target.value)} placeholder="Lista B" />
            <div className="row gap wrap">
              <button className="btn ghost sm" onClick={() => { const b = new Set(lines(compare)); apply((t) => lines(t).filter((l) => b.has(l)).join('\n')) }}>Em A e B</button>
              <button className="btn ghost sm" onClick={() => { const b = new Set(lines(compare)); apply((t) => lines(t).filter((l) => !b.has(l)).join('\n')) }}>Só em A</button>
              <button className="btn ghost sm" onClick={() => apply((t) => [...new Set([...lines(t), ...lines(compare)])].filter(Boolean).join('\n'))}>Juntar A + B</button>
            </div>
          </details>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Resultado</h3>
            <div className="row gap">
              <button className="btn ghost sm" onClick={() => setOutput('')} disabled={!output}>Recomeçar da entrada</button>
              <button className="btn sm" onClick={() => copy(output, toast)} disabled={!output}>Copiar</button>
            </div>
          </div>
          <textarea className="input mono" rows={12} value={output} readOnly placeholder="O resultado aparece aqui" />
          <small className="muted">{output ? `${lines(output).length} linhas` : ''}</small>
          <div className="row gap">
            <span className="small">Dividir em blocos de</span>
            <input className="input sm w-80" type="number" min="1" value={split} onChange={(e) => setSplit(e.target.value)} />
            <span className="small">linhas → {parts.length} bloco(s)</span>
          </div>
          <div className="row gap wrap">
            {parts.slice(0, 30).map((p, i) => <button key={i} className="btn ghost xs" onClick={() => copy(p, toast)}>Copiar bloco {i + 1}</button>)}
          </div>
        </section>
      </div>
    </>
  )
}
