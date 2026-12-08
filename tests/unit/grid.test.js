import { describe, it, expect } from 'vitest'
import { toCSV, toXLSX, cellText } from '../../src/core/exportData.js'
import { compareValues } from '../../src/core/DataGrid.jsx'

const cols = [
  { id: 'id', title: 'ID', type: 'id', value: (r) => r.id },
  { id: 'nome', title: 'Nome', type: 'text', value: (r) => r.nome },
  { id: 'gasto', title: 'Gasto', type: 'money', value: (r) => r.gasto },
  { id: 'pessoas', title: 'Pessoas', type: 'list', value: (r) => r.pessoas },
]
const rows = [
  { id: '1234567890123456', nome: 'Loja "A"; teste', gasto: '150050', pessoas: [{ id: '1', name: 'Ana' }, { id: '2', name: 'Rui' }] },
  { id: '99', nome: 'Ação <b>', gasto: null, pessoas: [] },
]

describe('exportação', () => {
  it('CSV protege IDs longos e escapa aspas e ;', () => {
    const csv = toCSV(cols, rows)
    expect(csv.startsWith('﻿"ID";"Nome"')).toBe(true)
    expect(csv).toContain('="1234567890123456";"Loja ""A""; teste";1500,5;"1 | Ana\n2 | Rui"')
  })
  it('XLSX é um zip válido com textos como string e dinheiro como número', () => {
    const bytes = toXLSX(cols, rows)
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4])
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('xl/worksheets/sheet1.xml')
    expect(text).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">1234567890123456</t></is></c>')
    expect(text).toContain('<c r="C2" s="2"><v>1500.5</v></c>')
    expect(text).toContain('Ação &lt;b&gt;')
    // diretório central aponta para 6 arquivos
    const dv = new DataView(bytes.buffer, bytes.length - 22)
    expect(dv.getUint32(0, true)).toBe(0x06054b50)
    expect(dv.getUint16(10, true)).toBe(6)
  })
  it('lista vira "ID | Nome" por linha', () => expect(cellText(cols[3], rows[0])).toBe('1 | Ana\n2 | Rui'))
})

describe('ordenação', () => {
  it('ID longo não vira número', () => {
    const a = { id: '10000000000000001' }; const b = { id: '10000000000000002' }
    expect(compareValues(cols[0], a, b)).toBeLessThan(0)
    expect(compareValues(cols[0], { id: '99' }, a)).toBeLessThan(0)
  })
  it('vazios por último e dinheiro numérico', () => {
    expect(compareValues(cols[2], rows[1], rows[0])).toBe(1)
    expect(compareValues(cols[2], { gasto: '900' }, { gasto: '1000' })).toBeLessThan(0)
  })
})
