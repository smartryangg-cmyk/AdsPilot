import { describe, expect, it } from 'vitest'
import * as T from '../../src/tools/text.js'
import { parseLine, parseText, toCsvRows } from '../../src/tools/ids.js'
import { allVariations, checkSpintax, countVariations, fillVars, hasSpintax, parseSpintax, spin } from '../../src/tools/spintax.js'
import { validateSchedule, toDate, toLocalInput, MIN_AHEAD_MS, MAX_AHEAD_MS } from '../../src/tools/schedule.js'
import { duplicateItem, exportLibrary, filterLibrary, importLibrary, normalizeItem, normalizeLibrary, pickContent } from '../../src/tools/content.js'
import { buildReply, findRule, normalizeRules, planReplies, ruleMatches } from '../../src/tools/autoreply.js'
import { formatRemaining, messagingWindow, searchConversations } from '../../src/tools/messaging.js'
import { buildBackup, restoreBackup } from '../../src/tools/backup.js'
import { setup } from '../harness.js'

const L = (s) => s.split('\n')
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length] }

describe('text.js', () => {
  it('splitLines / joinLines e contadores', () => {
    expect(T.splitLines('')).toEqual([])
    expect(T.splitLines('a\r\nb\nc')).toEqual(['a', 'b', 'c'])
    expect(T.textStats('a\n\na\nb')).toEqual({ lines: 4, filled: 3, empty: 1, unique: 2, chars: 6 })
    expect(T.textStats('')).toMatchObject({ lines: 0, chars: 0 })
  })
  it('remove duplicadas (com e sem maiúsculas) e mostra só repetidas', () => {
    expect(T.dedupe(L('b\na\nb\n\nc'))).toEqual(['b', 'a', '', 'c'])
    expect(T.dedupe(L('Ana\nana\nANA'), { ignoreCase: true })).toEqual(['Ana'])
    expect(T.dedupe(L('Ana\nana'))).toEqual(['Ana', 'ana'])
    expect(T.dedupe(L('a\nb\na\nc\nb\na'), { mode: 'repeated' })).toEqual(['a', 'b'])
  })
  it('ordena texto, números e ao contrário', () => {
    expect(T.sortLines(L('banana\nÁgua\nabacate'))).toEqual(['abacate', 'Água', 'banana'])
    expect(T.sortLines(L('10\n9\n100\nx'), { numeric: true })).toEqual(['9', '10', '100', 'x'])
    expect(T.sortLines(L('10\n9\n100\nx'), { numeric: true, desc: true })).toEqual(['100', '10', '9', 'x'])
    expect(T.sortLines(L('a\nc\nb'), { desc: true })).toEqual(['c', 'b', 'a'])
    expect(T.sortLines(L('item 2\nitem 10\nitem 1'))).toEqual(['item 1', 'item 2', 'item 10'])
  })
  it('embaralha mantendo os mesmos itens', () => {
    const src = L('1\n2\n3\n4\n5')
    const out = T.shuffle(src, seq(0.1, 0.9, 0.5, 0.3))
    expect([...out].sort()).toEqual(src)
    expect(src).toEqual(['1', '2', '3', '4', '5'])
    expect(T.shuffle(src, () => 0)).toEqual(['2', '3', '4', '5', '1'])
  })
  it('prefixo, sufixo e numeração pulam linhas vazias', () => {
    expect(T.addAffix(L('a\n\nb'), '>', '<')).toEqual(['>a<', '', '>b<'])
    expect(T.addAffix(L('a\n\nb'), '>', '', { skipEmpty: false })).toEqual(['>a', '>', '>b'])
    expect(T.numberLines(L('a\n\nb'))).toEqual(['1. a', '', '2. b'])
    expect(T.numberLines(L('a\nb'), { start: 10, template: '#{n} ' })).toEqual(['#10 a', '#11 b'])
  })
  it('maiúsculas, minúsculas, iniciais, aparar e vazias', () => {
    expect(T.upper(['ção'])).toEqual(['ÇÃO'])
    expect(T.lower(['ÁRVORE'])).toEqual(['árvore'])
    expect(T.titleCase(['joão da silva-souza'])).toEqual(['João Da Silva-Souza'])
    expect(T.trimLines(['  a   b  ', '\tc'])).toEqual(['a b', 'c'])
    expect(T.removeEmpty(['a', ' ', '', 'b'])).toEqual(['a', 'b'])
    expect(T.reverseLines(['a', 'b'])).toEqual(['b', 'a'])
  })
  it('localizar e substituir: texto literal, regex, maiúsculas e erro', () => {
    expect(T.findReplace('a.b.c', '.', '-')).toBe('a-b-c')
    expect(T.findReplace('preço $10', '$10', '$20')).toBe('preço $20')
    expect(T.findReplace('Ana ana', 'ana', 'X', { ignoreCase: true })).toBe('X X')
    expect(T.findReplace('id: 123, id: 456', 'id: (\\d+)', '$1', { regex: true })).toBe('123, 456')
    expect(T.findReplace('a,b', ',', '\\n', { regex: true })).toBe('a\nb')
    expect(T.findReplace('abc', '', 'x')).toBe('abc')
    expect(() => T.findReplace('abc', '(', 'x', { regex: true })).toThrow(/inválida/)
    expect(T.countMatches('a a A', 'a')).toBe(2)
    expect(T.countMatches('a a A', 'a', { ignoreCase: true })).toBe(3)
    expect(T.countMatches('x', '(', { regex: true })).toBe(0)
  })
  it('filtra linhas que contêm / não contêm (qualquer, todas, regex)', () => {
    const ls = L('Preço do vestido\nfrete grátis\npreço e frete\noutra')
    expect(T.filterLines(ls, 'preço, frete')).toEqual(ls.slice(0, 3))
    expect(T.filterLines(ls, 'preço, frete', { match: 'all' })).toEqual(['preço e frete'])
    expect(T.filterLines(ls, 'preço', { mode: 'remove' })).toEqual(['frete grátis', 'outra'])
    expect(T.filterLines(ls, 'Preço', { ignoreCase: false })).toEqual(['Preço do vestido'])
    expect(T.filterLines(ls, '^o', { regex: true })).toEqual(['outra'])
    expect(T.filterLines(ls, '')).toEqual(ls)
    expect(() => T.filterLines(ls, '[', { regex: true })).toThrow(/inválida/)
  })
  it('remove linhas de uma lista de exclusão', () => {
    expect(T.excludeList(L('a\nB\nc'), ['b', 'c'], { ignoreCase: true })).toEqual(['a'])
    expect(T.excludeList(L('a\nB'), ['b'])).toEqual(['a', 'B'])
  })
  it('extrai números, e-mails, links, IDs, telefones, hashtags e regex própria', () => {
    const t = 'Fale com ana@loja.example ou bob.s+x@mail.example.com. Site https://loja.example/p?id=1, conta act_123456 e página 100012345678901. Tel (11) 98765-4321 #promo #Verão'
    expect(T.extract(t, 'emails')).toEqual(['ana@loja.example', 'bob.s+x@mail.example.com'])
    expect(T.extract(t, 'links')).toEqual(['https://loja.example/p?id=1'])
    expect(T.extract(t, 'ids')).toEqual(['act_123456', '100012345678901'])
    expect(T.extract(t, 'phones')).toEqual(['(11) 98765-4321'])
    expect(T.extract(t, 'hashtags')).toEqual(['#promo', '#Verão'])
    expect(T.extract('1 2 2 3,5', 'numbers')).toEqual(['1', '2', '3,5'])
    expect(T.extract('1 2 2', 'numbers', { unique: false })).toEqual(['1', '2', '2'])
    expect(T.extract('pedido #12 e pedido #13', 'custom', { custom: '#\\d+' })).toEqual(['#12', '#13'])
    expect(T.extract('x', 'custom', { custom: '' })).toEqual([])
    expect(() => T.extract('x', 'custom', { custom: '(' })).toThrow(/inválida/)
    expect(() => T.extract('x', 'nada')).toThrow()
  })
  it('divide em blocos, junta e separa com separador', () => {
    expect(T.chunk(L('a\nb\n\nc\nd\ne'), 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
    expect(T.chunk(['a'], 0)).toEqual([['a']])
    expect(T.joinWith(L('a\n\nb'), ', ')).toBe('a, b')
    expect(T.joinWith(L('a\nb'), '\\t')).toBe('a\tb')
    expect(T.splitBy('a, b,,c', ',')).toEqual(['a', 'b', 'c'])
    expect(T.splitBy('a;b\nc', ';')).toEqual(['a', 'b', 'c'])
  })
  it('pega coluna por delimitador (base 1, negativa do fim) e troca campos', () => {
    const ls = L('id;nome;email\n1;Ana;a@x\n2;Bia')
    expect(T.column(ls, ';', 2)).toEqual(['nome', 'Ana', 'Bia'])
    expect(T.column(ls, ';', 3)).toEqual(['email', 'a@x'])
    expect(T.column(ls, ';', 3, { keepMissing: true })).toEqual(['email', 'a@x', ''])
    expect(T.column(ls, ';', -1)).toEqual(['email', 'a@x', 'Bia'])
    expect(T.column(['a\tb'], '\\t', 2)).toEqual(['b'])
    expect(() => T.column(ls, '', 1)).toThrow(/separador/)
    expect(() => T.column(ls, ';', 0)).toThrow(/começa em 1/)
    expect(T.swapFields(['a|b|c', 'x'], '|', 1, 3)).toEqual(['c|b|a', 'x'])
  })
  it('une duas listas linha a linha', () => {
    expect(T.zipLines(['a', 'b'], ['1'], ':')).toEqual(['a:1', 'b:'])
  })
  it('compara duas listas: só em A, só em B, em ambas, união', () => {
    const r = T.compareLists(L('a\nb\nc\nc\n'), L('B\nc\nd'), { ignoreCase: true })
    expect(r.onlyA).toEqual(['a'])
    expect(r.onlyB).toEqual(['d'])
    expect(r.both).toEqual(['b', 'c'])
    expect(r.union).toEqual(['a', 'b', 'c', 'd'])
    const s = T.compareLists(['a', 'B'], ['b'])
    expect(s.onlyA).toEqual(['a', 'B'])
  })
  it('catálogo de operações rápidas roda e encadeia', () => {
    let t = 'b\na\nb\n\nc'
    for (const id of ['dedupe', 'empty', 'sort']) t = T.opById[id].run(t, {})
    expect(t).toBe('a\nb\nc')
    expect(T.opById.number.run(t)).toBe('1. a\n2. b\n3. c')
    expect(T.opById.repeated.run('a\nb\na')).toBe('a')
    expect(T.opById.shuffle.run('a\nb', {}, { rand: () => 0 })).toBe('b\na')
    for (const o of T.OPERATIONS) expect(typeof o.run('x\ny', {}, { rand: () => 0.5 })).toBe('string')
  })
})

describe('ids.js', () => {
  const one = (s) => parseLine(s)
  const pick = (s, type) => one(s).find((r) => r.type === type)
  it('contas e Business pelo Gerenciador', () => {
    const r = one('https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321&business_id=555&selected_campaign_ids=111,222&selected_adset_ids=333&selected_ad_ids=444')
    expect(r.map((x) => [x.type, x.id])).toEqual([['adaccount', 'act_987654321'], ['business', '555'], ['campaign', '111'], ['campaign', '222'], ['adset', '333'], ['ad', '444']])
    expect(pick('https://business.facebook.com/latest/settings/ad-accounts/1234567890?business_id=555666777', 'adaccount').id).toBe('act_1234567890')
    expect(pick('https://business.facebook.com/latest/settings/ad-accounts/1234567890?business_id=555666777', 'business').id).toBe('555666777')
    expect(pick('https://business.facebook.com/settings/pages/112233?business_id=1', 'page').id).toBe('112233')
    expect(pick('https://business.facebook.com/settings/people/9988?business_id=1', 'bmuser').id).toBe('9988')
    expect(pick('https://business.facebook.com/settings/?business_id=555666777', 'business').id).toBe('555666777')
    expect(pick('https://www.facebook.com/adsmanager/manage/ads?act=42&selected_campaign_ids=120200%2C120201', 'campaign').id).toBe('120200')
    expect(one('https://www.facebook.com/adsmanager/manage/ads?act=42&selected_campaign_ids=120200%2C120201').filter((x) => x.type === 'campaign')).toHaveLength(2)
  })
  it('pixel / conjunto de dados', () => {
    expect(pick('https://business.facebook.com/events_manager2/list/pixel/778899/overview?act=1', 'pixel').id).toBe('778899')
    expect(pick('https://business.facebook.com/events_manager2/list/dataset/665544', 'pixel').id).toBe('665544')
    expect(pick('https://business.facebook.com/x?pixel_id=12345', 'pixel').id).toBe('12345')
  })
  it('perfil/Página, posts, fotos, vídeos, grupos, eventos, reels', () => {
    expect(pick('https://www.facebook.com/profile.php?id=100012345678901', 'profile').id).toBe('100012345678901')
    expect(pick('https://m.facebook.com/permalink.php?story_fbid=777&id=100012345678901', 'post').id).toBe('100012345678901_777')
    expect(pick('https://www.facebook.com/photo/?fbid=555&set=a.444', 'photo').id).toBe('555')
    expect(pick('https://www.facebook.com/photo/?fbid=555&set=a.444', 'album').id).toBe('444')
    expect(pick('https://www.facebook.com/watch/?v=12345678', 'video').id).toBe('12345678')
    expect(pick('https://www.facebook.com/lojaaurora/videos/987654321/', 'video').id).toBe('987654321')
    expect(pick('https://www.facebook.com/123456789/posts/555', 'post').id).toBe('123456789_555')
    expect(pick('https://www.facebook.com/lojaaurora/posts/555', 'post').id).toBe('555')
    expect(pick('https://www.facebook.com/groups/123456789012345', 'group').id).toBe('123456789012345')
    const g = one('https://www.facebook.com/groups/123456789012345/posts/987654321098765')
    expect(g.map((x) => [x.type, x.id])).toEqual([['group', '123456789012345'], ['post', '987654321098765']])
    expect(pick('https://www.facebook.com/groups/meugrupo', 'group')).toMatchObject({ id: '', note: expect.stringContaining('meugrupo') })
    expect(pick('https://www.facebook.com/events/31415926/', 'event').id).toBe('31415926')
    expect(pick('https://www.facebook.com/reel/27182818', 'reel').id).toBe('27182818')
    expect(pick('https://www.facebook.com/pages/Loja-Aurora/104455667788', 'page').id).toBe('104455667788')
    expect(pick('https://www.facebook.com/Loja-Aurora-104455667788/', 'page').id).toBe('104455667788')
    expect(pick('https://www.facebook.com/ads/library/?id=99887766', 'adlibrary').id).toBe('99887766')
    expect(pick('https://www.facebook.com/ads/library/?view_all_page_id=11223344', 'page').id).toBe('11223344')
  })
  it('pfbid, nomes de usuário e links curtos ficam marcados', () => {
    const p = one('https://www.facebook.com/lojaaurora/posts/pfbid02abcDEF')
    expect(p.find((x) => x.type === 'post')).toMatchObject({ id: '', needsApi: true })
    expect(p.find((x) => x.type === 'username')).toMatchObject({ username: 'lojaaurora', resolvable: true })
    expect(pick('https://www.facebook.com/permalink.php?story_fbid=pfbid0xyz&id=100012345678901', 'post')).toMatchObject({ id: '', needsApi: true })
    expect(pick('https://www.facebook.com/minhaloja', 'username')).toMatchObject({ username: 'minhaloja', needsApi: true, resolvable: true })
    expect(one('https://fb.me/abc')[0]).toMatchObject({ type: 'unknown', id: '' })
    expect(one('https://www.facebook.com/share/p/AbC123/')[0].note).toMatch(/compartilhamento/)
    expect(one('pfbid0abc')[0]).toMatchObject({ type: 'post', needsApi: true })
  })
  it('texto solto, outros domínios e linhas vazias', () => {
    expect(one('act_123 e act_456').map((x) => x.id)).toEqual(['act_123', 'act_456'])
    expect(one('100012345678901')[0]).toMatchObject({ type: 'number', id: '100012345678901' })
    expect(one('@lojaaurora')[0]).toMatchObject({ type: 'username', username: 'lojaaurora' })
    expect(one('https://example.com/x?id=1')[0]).toMatchObject({ type: 'unknown' })
    expect(one('')).toEqual([])
    expect(one('pedido 1234567 do cliente')[0]).toMatchObject({ type: 'number', id: '1234567' })
  })
  it('parseText junta linhas, ignora repetidos e gera CSV', () => {
    const t = 'act_1\nhttps://www.facebook.com/adsmanager?act=1\n\nhttps://www.facebook.com/x'
    const r = parseText(t)
    expect(r.dupes).toBe(1)
    expect(r.rows.map((x) => x.line)).toEqual([1, 4])
    expect(parseText(t, { dedupe: false }).rows).toHaveLength(3)
    expect(toCsvRows(r.rows)[0]).toEqual({ tipo: 'Conta de anúncio', id: 'act_1', origem: 'act_1', observacao: '' })
  })
})

describe('spintax.js', () => {
  it('sorteia alternativas, inclusive aninhadas', () => {
    expect(spin('{Oi|Olá} mundo', () => 0)).toBe('Oi mundo')
    expect(spin('{Oi|Olá} mundo', () => 0.99)).toBe('Olá mundo')
    expect(spin('{a|{b|c}}', seq(0.9, 0.9))).toBe('c')
    expect(spin('{a|{b|c}}', seq(0.9, 0))).toBe('b')
    const seen = new Set(Array.from({ length: 200 }, () => spin('{a|b|c}')))
    expect([...seen].sort()).toEqual(['a', 'b', 'c'])
  })
  it('mantém variáveis, chaves soltas e textos sem spintax', () => {
    expect(spin('Oi {nome}!')).toBe('Oi {nome}!')
    expect(spin('{Oi|Olá} {nome}', () => 0)).toBe('Oi {nome}')
    expect(spin('{a|b', () => 0)).toBe('{a|b')
    expect(spin('a} | b', () => 0)).toBe('a} | b')
    expect(spin('{x|{nome}}', () => 0.99)).toBe('{nome}')
    expect(spin('')).toBe('')
    expect(hasSpintax('Oi {nome}')).toBe(false)
    expect(hasSpintax('{a|b}')).toBe(true)
  })
  it('conta e lista variações', () => {
    expect(countVariations('sem spin')).toBe(1)
    expect(countVariations('{a|b} {c|d|e}')).toBe(6)
    expect(countVariations('{a|{b|c}}')).toBe(3)
    expect(allVariations('{a|b}{1|2}').sort()).toEqual(['a1', 'a2', 'b1', 'b2'])
    expect(allVariations('{a|b}{1|2}', 3)).toHaveLength(3)
    expect(parseSpintax('x{a|b}y')).toHaveLength(3)
  })
  it('aponta problemas de sintaxe e preenche variáveis', () => {
    expect(checkSpintax('{a|b}')).toEqual([])
    expect(checkSpintax('{a|b')).toEqual(['Há uma "{" sem fechar'])
    expect(checkSpintax('a}')).toEqual(['Há uma "}" sem a "{" correspondente'])
    expect(checkSpintax('{a||b}')[0]).toMatch(/vazia/)
    expect(fillVars('Oi {nome}, {x}', { nome: 'Ana' })).toBe('Oi Ana, {x}')
  })
})

describe('schedule.js (agendamento: 10 min a 30 dias)', () => {
  const now = new Date(2026, 11, 8, 12, 0).getTime()
  it('vazio publica agora', () => { expect(validateSchedule('', now)).toMatchObject({ ok: true, empty: true }) })
  it('recusa passado, menos de 10 min e mais de 30 dias', () => {
    expect(validateSchedule('2020-01-01T10:00', now)).toMatchObject({ ok: false, error: expect.stringContaining('10 minutos') })
    expect(validateSchedule(now + MIN_AHEAD_MS - 1000, now).ok).toBe(false)
    expect(validateSchedule(now + MAX_AHEAD_MS + 60e3, now)).toMatchObject({ ok: false, error: expect.stringContaining('30 dias') })
    expect(validateSchedule('não é data', now)).toMatchObject({ ok: false, error: expect.stringContaining('inválida') })
  })
  it('aceita dentro da janela e devolve unix em segundos', () => {
    const r = validateSchedule('2026-12-08T12:10', now)
    expect(r.ok).toBe(true)
    expect(r.unix).toBe(Math.floor((now + MIN_AHEAD_MS) / 1000))
    expect(validateSchedule(now + MAX_AHEAD_MS, now).ok).toBe(true)
    expect(validateSchedule(new Date(now + 86400e3), now).ok).toBe(true)
  })
  it('datetime-local é hora local e ida e volta funciona', () => {
    const d = toDate('2026-12-24T18:30')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 24, 18, 30])
    expect(toLocalInput(d)).toBe('2026-12-24T18:30')
  })
})

describe('content.js (biblioteca)', () => {
  it('normaliza formato antigo e descarta itens sem texto', () => {
    const it = normalizeItem({ id: 1, title: ' T ', tag: 'promoção', text: ' oi ', link: '' })
    expect(it).toMatchObject({ id: '1', title: 'T', text: 'oi', tags: ['promoção'], variations: [] })
    expect(normalizeItem({ text: '' })).toBeNull()
    expect(normalizeLibrary([{ text: 'a', tags: ['x', 'x', ' y '] }, null])[0].tags).toEqual(['x', 'y'])
  })
  it('exporta, importa (sem sobrescrever ids) e recusa arquivo errado', () => {
    const cur = normalizeLibrary([{ id: 'a', text: 'um' }])
    const out = exportLibrary(cur)
    expect(out.format).toBe('adspilot.library.v1')
    const r = importLibrary(cur, { items: [{ id: 'a', text: 'dois' }, { text: '' }, { text: 'três' }] })
    expect(r.added).toBe(2)
    expect(r.skipped).toBe(1)
    expect(new Set(r.items.map((i) => i.id)).size).toBe(3)
    expect(importLibrary([], [{ text: 'x' }]).added).toBe(1)
    expect(() => importLibrary(cur, { foo: 1 })).toThrow(/biblioteca/)
  })
  it('duplica, filtra e sorteia texto + variações + spintax', () => {
    const [a, b] = normalizeLibrary([{ id: 'a', title: 'Promo', tags: ['promoção'], text: '{Oi|Olá}' , variations: ['Tchau'] }, { id: 'b', title: 'Aula', tags: ['aula'], text: 'Ação' }])
    const d = duplicateItem(a)
    expect(d.id).not.toBe('a')
    expect(d.title).toBe('Promo (cópia)')
    expect(filterLibrary([a, b], { tag: 'aula' })).toEqual([b])
    expect(filterLibrary([a, b], { q: 'acao' })).toEqual([b])
    expect(pickContent(a, () => 0)).toBe('Oi')
    expect(pickContent(a, () => 0.99)).toBe('Tchau')
    expect(pickContent({ text: '', variations: [] })).toBe('')
  })
})

describe('autoreply.js', () => {
  const rules = normalizeRules([
    { id: 1, keywords: 'preço, valor', reply: '{Oi|Olá} {nome}, valores no direct', on: true },
    { id: 2, keywords: 'frete, recife', mode: 'all', reply: 'Frete para Recife: R$ 20', on: true },
    { id: 3, keywords: 'frete', exclude: 'grátis', reply: 'Frete a partir de R$ 10', on: true },
    { id: 4, keywords: '', reply: 'desligada pega tudo', on: false },
  ])
  it('qualquer, todas, não contém e acentos', () => {
    expect(findRule(rules, 'Qual o PREÇO?').id).toBe('1')
    expect(findRule(rules, 'qual o preco?').id).toBe('1')
    expect(findRule(rules, 'Quanto fica o frete pra Recife?').id).toBe('2')
    expect(findRule(rules, 'tem frete?').id).toBe('3')
    expect(findRule(rules, 'frete grátis?')).toBeNull()
    expect(findRule(rules, 'lindo')).toBeNull()
    expect(ruleMatches({ keywords: '', reply: 'x', on: true }, 'qualquer coisa')).toBe(true)
    expect(ruleMatches({ keywords: 'a', reply: '', on: true }, 'a')).toBe(false)
  })
  it('monta a resposta com primeiro nome e spintax', () => {
    expect(buildReply(rules[0], { from: { name: 'Juliana Alves' } }, () => 0)).toBe('Oi Juliana, valores no direct')
    expect(buildReply({ reply: '{nome}, oi' }, { from: {} })).toBe('oi')
  })
  it('plano pula a própria Página, histórico, já respondidos, respostas e respeita o limite', () => {
    const cs = [
      { id: 'c1', message: 'preço?', from: { name: 'Ana' } },
      { id: 'c2', message: 'preço?', from: { id: 'pg', name: 'Página' } },
      { id: 'c3', message: 'preço?', from: { name: 'Bia' } },
      { id: 'c4', message: 'preço?', from: { name: 'Caio' }, answeredByPage: true },
      { id: 'c5', message: 'preço?', from: { name: 'Davi' }, parent_id: 'c1' },
      { id: 'c6', message: 'lindo', from: { name: 'Eva' } },
      { id: 'c7', message: 'valor?', from: { name: 'Fábio' } },
      { id: 'c8', message: 'valor?', from: { name: 'Gil' } },
    ]
    const r = planReplies(cs, { rules, pageId: 'pg', done: ['c3', { id: 'zz' }], limit: 2, rand: () => 0 })
    expect(r.items.map((i) => i.comment.id)).toEqual(['c1', 'c7'])
    expect(r.items[0].reply).toBe('Oi Ana, valores no direct')
    expect(r.skipped).toEqual({ own: 1, history: 1, answered: 1, nested: 1, noRule: 1, overLimit: 1 })
    const all = planReplies(cs, { rules, pageId: 'pg', onlyTopLevel: false, limit: 0 })
    expect(all.items.map((i) => i.comment.id)).toEqual(['c1', 'c3', 'c4', 'c5', 'c7', 'c8'])
  })
})

describe('messaging.js (janela de 24 h)', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  const msg = (from, iso) => ({ from: { id: from }, created_time: iso })
  it('aberta até 24 h após a última mensagem da pessoa', () => {
    const w = messagingWindow([msg('u', '2026-12-07T20:00:00Z'), msg('pg', '2026-12-08T11:00:00Z')], 'pg', now)
    expect(w.open).toBe(true)
    expect(w.remainingMs).toBe(8 * 3600e3)
    expect(formatRemaining(w.remainingMs)).toBe('8 h 00 min')
    expect(formatRemaining(5 * 60e3)).toBe('5 min')
  })
  it('fechada depois de 24 h, mesmo se a Página escreveu depois', () => {
    const w = messagingWindow([msg('u', '2026-12-07T11:59:00Z'), msg('pg', '2026-12-08T11:00:00Z')], 'pg', now)
    expect(w.open).toBe(false)
    expect(messagingWindow([msg('pg', '2026-12-08T11:00:00Z')], 'pg', now).open).toBe(false)
  })
  it('busca por nome, trecho e Página', () => {
    const cs = [{ id: 1, snippet: 'Oi', _page: { id: 'pg', name: 'Loja' }, participants: { data: [{ id: 'u', name: 'Júlia' }, { id: 'pg', name: 'Loja' }] } }]
    expect(searchConversations(cs, 'julia')).toHaveLength(1)
    expect(searchConversations(cs, 'xyz')).toHaveLength(0)
    expect(searchConversations(cs, '')).toHaveLength(1)
  })
})

describe('backup.js', () => {
  const entries = [
    ['adspilot.settings', JSON.stringify({ token: 'SEGREDO', demo: false, version: 'v26.0' })],
    ['adspilot.notify', JSON.stringify({ enabled: true, botToken: 'BOT', chatId: '1' })],
    ['adspilot.library', JSON.stringify([{ id: 'a', text: 'x' }])],
    ['outra.coisa', '1'],
  ]
  it('exporta sem tokens por padrão e com tokens se pedido', () => {
    const b = buildBackup(entries)
    expect(b.data['adspilot.settings']).toEqual({ demo: false, version: 'v26.0' })
    expect(b.data['adspilot.notify']).toEqual({ enabled: true, chatId: '1' })
    expect(b.data['outra.coisa']).toBeUndefined()
    expect(JSON.stringify(b)).not.toContain('SEGREDO')
    const c = buildBackup(entries, { includeSecrets: true })
    expect(c.data['adspilot.settings'].token).toBe('SEGREDO')
  })
  it('importa mantendo o token atual quando o arquivo não tem', () => {
    const b = buildBackup(entries)
    const out = Object.fromEntries(restoreBackup(b, { 'adspilot.settings': JSON.stringify({ token: 'ATUAL' }) }))
    expect(JSON.parse(out['adspilot.settings'])).toEqual({ demo: false, version: 'v26.0', token: 'ATUAL' })
    expect(JSON.parse(out['adspilot.library'])).toEqual([{ id: 'a', text: 'x' }])
    expect(() => restoreBackup({ foo: 1 })).toThrow(/backup/)
  })
})

describe('mock: GET /me/permissions', () => {
  it('devolve permissões concedidas e recusadas', async () => {
    const { api } = setup()
    const r = await api.get('me/permissions')
    expect(r.data.find((p) => p.permission === 'ads_management').status).toBe('granted')
    expect(r.data.find((p) => p.permission === 'pages_manage_metadata').status).toBe('declined')
    const pages = await api.list('me/accounts', { fields: 'id,username' })
    expect(pages.find((p) => p.id === 'pg_1').username).toBe('lojaaurora')
  })
})
