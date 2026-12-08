import puppeteer from 'puppeteer-core'

const BASE = process.env.E2E_BASE || 'http://localhost:5179/'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' })
const page = await browser.newPage()
await page.setViewport({ width: 1400, height: 900 })
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()) })
await page.evaluateOnNewDocument(() => { if (navigator.clipboard) navigator.clipboard.writeText = async () => {} })

const results = []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const text = () => page.evaluate(() => document.querySelector('main').innerText.replace(/\u00a0/g, ' '))
async function clickText(sel, t) {
  const ok = await page.evaluate((sel, t) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.innerText.trim().startsWith(t))
    if (!el) return false
    el.click(); return true
  }, sel, t)
  if (!ok) throw new Error(`não achei "${t}" em ${sel}`)
  await sleep(500)
}
async function go(r) { await page.goto('about:blank'); await page.goto(BASE + '#/' + r); await sleep(1100) }
const ONLY = process.env.E2E_ONLY
let inModule = false
async function step(name, fn) {
  if (ONLY && !inModule) return
  const before = errors.length
  try { await fn(); results.push([errors.length > before ? 'ERRO' : 'OK', name, errors.slice(before).join(' | ')]) }
  catch (e) { results.push(['FALHOU', name, e.message + ' ' + errors.slice(before).join(' | ')]) }
}
const expect = async (s) => { const t = await text(); if (!t.includes(s)) throw new Error(`faltou "${s}"`) }
async function type(sel, value, idx = 0) {
  const els = await page.$$(sel); await els[idx].click({ clickCount: 3 }); await els[idx].type(value)
}

await page.goto(BASE); await sleep(500)
await page.evaluate(() => localStorage.clear())

await step('Visão geral', async () => { await go('overview'); await expect('R$ 4.598,90'); await expect('Clínica Vita'); await expect('Campanhas que mais gastam') })
await step('Visão geral → Ver alerta leva a Contas', async () => { await clickText('button', 'Ver'); const h = await page.evaluate(() => location.hash); if (h !== '#/ads') throw new Error(h) })

const gridRows = () => page.$$eval('.g-table tbody tr', (r) => r.length)
const selCount = () => page.$eval('[data-testid=sel-count]', (e) => e.innerText)
const toastText = () => page.evaluate(() => document.querySelector('.toasts').innerText)
async function waitRun() { for (let i = 0; i < 80; i++) { if (!(await page.$('.m-stop'))) return; await sleep(250) } throw new Error('execução não terminou') }

await step('Contas: grade, filtro geral, busca e limpar filtros', async () => {
  await go('ads'); await expect('Prisma — Perpétuo')
  if ((await gridRows()) !== 5) throw new Error('linhas: ' + (await gridRows()))
  await page.select('.g-toolbar select', 'problema'); await sleep(200)
  if ((await gridRows()) !== 2) throw new Error('filtro: ' + (await gridRows()))
  await clickText('button', 'Limpar filtros'); await sleep(200)
  await type('.g-search', 'vita'); await sleep(200)
  if ((await gridRows()) !== 1) throw new Error('busca: ' + (await gridRows()))
})
await step('Contas: seleção some quando o filtro esconde a linha', async () => {
  await go('ads'); await page.click('.g-table thead input[type=checkbox]'); await sleep(150)
  if ((await selCount()) !== '5') throw new Error('selecionadas: ' + (await selCount()))
  await page.select('.g-toolbar select', 'ok'); await sleep(200)
  if ((await selCount()) !== '3') throw new Error('após filtro: ' + (await selCount()))
  await clickText('button', 'Limpar filtros'); await sleep(200)
  if ((await selCount()) !== '3') throw new Error('após limpar: ' + (await selCount()))
})
await step('Contas: ordenar por coluna e ocultar coluna', async () => {
  await go('ads')
  await clickText('.g-th', 'CONTA'); await sleep(150)
  let first = await page.$eval('.g-table tbody tr td:nth-child(3)', (e) => e.innerText); if (!first.startsWith('Clínica')) throw new Error('asc: ' + first)
  await clickText('.g-th', 'CONTA'); await sleep(150)
  first = await page.$eval('.g-table tbody tr td:nth-child(3)', (e) => e.innerText); if (!first.startsWith('Prisma')) throw new Error('desc: ' + first)
  await clickText('button', 'Colunas'); await page.evaluate(() => [...document.querySelectorAll('.g-colslist label')].find((l) => l.innerText.trim().startsWith('Nota')).click()); await clickText('.g-colsdialog button', 'Concluir')
  const heads = await page.$$eval('.g-th', (h) => h.map((x) => x.innerText)); if (heads.includes('NOTA')) throw new Error('coluna não ocultou')
  await clickText('button', 'Colunas'); await clickText('.g-colsdialog button', 'Restaurar padrão'); await clickText('.g-colsdialog button', 'Concluir')
})
await step('Contas: rodar "Renomear contas" em 2 linhas e ver o progresso', async () => {
  await go('ads')
  const boxes = await page.$$('.g-table tbody input[type=checkbox]'); await boxes[0].click(); await boxes[1].click()
  await page.click('[data-util=renomear] .switch'); await sleep(200)
  await page.type('[data-util=renomear] textarea', 'Cliente Um\nCliente Dois')
  await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
  await expect('Renomeada para “Cliente Um”'); await expect('Cliente Dois')
  const t = await toastText(); if (!t.includes('Renomear contas: CONCLUÍDO 2')) throw new Error('resumo: ' + t)
  await clickText('.g-prog button', 'log'); await expect('Log da linha act_1001'); await page.keyboard.press('Escape')
  await page.click('[data-util=renomear] .switch')
})
await step('Contas: iniciar sem seleção ou sem utilitário avisa', async () => {
  await go('ads'); await clickText('button', 'Iniciar'); await sleep(200)
  let t = await toastText(); if (!t.includes('Marque ao menos uma linha')) throw new Error(t)
  await page.click('.g-table tbody input[type=checkbox]'); await clickText('button', 'Iniciar'); await sleep(200)
  t = await toastText(); if (!t.includes('Ligue ao menos um utilitário')) throw new Error(t)
})
await step('Contas: utilitário perigoso pede confirmação; erro aparece por linha e "Selecionar falhas" funciona', async () => {
  await go('ads'); await page.click('.g-table thead input[type=checkbox]')
  await page.click('[data-util=limite] .switch'); await sleep(200)
  await page.type('[data-util=limite] input.input', '2500,00')
  await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
  await expect('Limite: R$ 2.500,00'); await expect('Conta desativada')
  await clickText('button', 'Selecionar falhas'); await sleep(200)
  if ((await selCount()) !== '1') throw new Error('falhas: ' + (await selCount()))
  await page.click('[data-util=limite] .switch'); await sleep(250); await page.click('[data-util=remover-pessoas] .switch'); await sleep(250)
  await clickText('button', 'Iniciar'); await expect('Confirmar execução'); await expect('difícil de desfazer')
  await clickText('.modal button', 'Cancelar')
  await page.click('[data-util=remover-pessoas] .switch')
})
await step('Contas: menu de contexto copia IDs e intervalo vira seleção', async () => {
  await go('ads')
  const cells = await page.$$('.g-table tbody tr td:nth-child(4)')
  const a = await cells[0].boundingBox(); const b = await cells[2].boundingBox()
  await page.mouse.move(a.x + 5, a.y + 5); await page.mouse.down(); await page.mouse.move(b.x + 8, b.y + 8, { steps: 4 }); await page.mouse.up(); await sleep(150)
  await expect('Intervalo 3')
  await page.mouse.click(b.x + 8, b.y + 8, { button: 'right' }); await sleep(150)
  await clickText('.g-menu button', 'Selecionar intervalo destacado'); await sleep(150)
  if ((await selCount()) !== '3') throw new Error('seleção: ' + (await selCount()))
})
await step('Cobertura lista o que existe e o que ficou de fora', async () => { await go('coverage'); await expect('Contas de anúncio'); await expect('que não fazemos') })

// ---------- Utilitários e conteúdo (Mensagens, Resposta automática, Biblioteca, Publicar, Texto, Extrair IDs, Configurações) ----------
const valueOf = (sel) => page.$eval(sel, (e) => e.value)
const count = (sel) => page.$$eval(sel, (l) => l.length)
async function setValue(sel, v) {
  await page.$eval(sel, (e, v) => { const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : e.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, v); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })) }, v)
  await sleep(150)
}
// captura o arquivo gerado por um botão de download (Blob passado a URL.createObjectURL)
async function captureDownload(fn) {
  await page.evaluate(() => {
    window.__dl = null
    if (!window.__dlWrapped) { const o = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__dl = b; return o(b) }; window.__dlWrapped = true }
  })
  await fn(); await sleep(300)
  return page.evaluate(async () => (window.__dl ? await window.__dl.text() : null))
}
async function uploadJSON(sel, obj) {
  const { writeFileSync } = await import('node:fs')
  const f = `/tmp/adspilot-e2e-${Date.now()}.json`
  writeFileSync(f, JSON.stringify(obj))
  const input = await page.$(sel); await input.uploadFile(f); await sleep(800)
}

await step('Mensagens: abrir, resposta rápida, enviar com Enter, não lidas', async () => {
  await go('inbox'); await clickText('.conv', 'Juliana'); await sleep(500); await expect('pedido #4412'); await expect('Janela de resposta aberta')
  await clickText('.quick button', 'Pode me passar'); await page.focus('.u-composer textarea'); await page.keyboard.press('Enter'); await sleep(600)
  await expect('Pode me passar o número do pedido?')
  if ((await valueOf('.u-composer textarea')) !== '') throw new Error('caixa não limpou')
  await page.click('[data-testid=tab-unread]'); await sleep(200)
  const n = await count('.conv'); if (n !== 2) throw new Error('não lidas: ' + n)
})
await step('Mensagens: busca e respostas rápidas salvas', async () => {
  await go('inbox'); await type('input[aria-label="Buscar conversa"]', 'rogério'); await sleep(200)
  if ((await count('.conv')) !== 1) throw new Error('busca: ' + (await count('.conv')))
  await clickText('button', 'Respostas rápidas'); await type('.modal input[aria-label="Nova resposta rápida"]', 'Resposta salva no teste'); await clickText('.modal button', 'Adicionar'); await clickText('.modal button', 'Salvar')
  await go('inbox'); await clickText('.conv', 'Paula'); await sleep(500)
  const q = await page.$$eval('.quick button', (b) => b.map((x) => x.innerText)); if (!q.includes('Resposta salva no teste')) throw new Error(q.join(','))
})
await step('Mensagens: fora da janela de 24 h o envio é bloqueado', async () => {
  await go('inbox')
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 2 * 86400e3 }) // relógio 2 dias à frente
  await clickText('.conv', 'Paula'); await sleep(600)
  await expect('Janela de 24 h encerrada'); await expect('política de mensagens da Meta')
  const dis = await page.$eval('.u-composer textarea', (e) => e.disabled); if (!dis) throw new Error('caixa não bloqueou')
})

await step('Resposta automática: limite por execução', async () => {
  await go('autoreply'); await setValue('input[aria-label="Limite por execução"]', '2')
  await clickText('button', 'Buscar comentários'); await sleep(1500)
  if ((await count('[data-comment]')) !== 2) throw new Error('itens: ' + (await count('[data-comment]')))
  await expect('1 acima do limite')
  await setValue('input[aria-label="Limite por execução"]', '20')
})
await step('Resposta automática: pré-visualizar, responder e não repetir', async () => {
  await go('autoreply'); await clickText('button', 'Buscar comentários'); await sleep(1500)
  await expect('Juliana: “Qual o preço do vestido azul?”'); await expect('Juliana! Te mandamos os valores')
  const t = await text(); if (t.includes('Lindos demais')) throw new Error('comentário sem regra entrou')
  if ((await count('[data-comment]')) !== 3) throw new Error('itens: ' + (await count('[data-comment]')))
  await clickText('button', 'Responder 3'); await sleep(1500)
  if (!(await toastText()).includes('3 comentário(s) respondido(s)')) throw new Error(await toastText())
  await clickText('button', 'Buscar comentários'); await sleep(1500)
  await expect('0 comentário(s) para responder'); await expect('já respondidos')
  await clickText('button', 'Histórico'); await expect('Histórico de respostas (3)'); await clickText('.modal button', 'Fechar')
})
await step('Resposta automática: nova regra persiste e o teste de regras usa spintax/nome', async () => {
  await clickText('button', 'Nova regra')
  const ins = await page.$$('.rule input[aria-label="Palavras-chave"]'); await ins[ins.length - 1].type('tamanho')
  const rs = await page.$$('.rule textarea'); await rs[rs.length - 1].type('{Temos|Trabalhamos com} P ao GG, {nome}')
  await go('autoreply'); const n = await count('.rule'); if (n !== 4) throw new Error('regras: ' + n)
  await type('input[aria-label="Comentário de exemplo"]', 'tem tamanho G?'); await sleep(200)
  const r = await page.$eval('[data-testid=rule-test]', (e) => e.innerText); if (!/^(Temos|Trabalhamos com) P ao GG, Maria$/.test(r)) throw new Error(r)
})

await step('Biblioteca: criar com spintax e etiquetas, pré-visualizar sorteio', async () => {
  await go('library'); await clickText('button', 'Novo conteúdo')
  const ins = await page.$$('.modal input'); await ins[0].type('Teste'); await ins[1].type('teste, verão')
  await page.type('.modal textarea', '{Bom dia|Boa tarde} pessoal 123')
  await clickText('.modal button', 'Pré-visualizar sorteio')
  const s = await page.$eval('[data-testid=spin-sample]', (e) => e.innerText); if (!/^(Bom dia|Boa tarde) pessoal 123$/.test(s)) throw new Error(s)
  await clickText('.modal button', 'Salvar'); await expect('pessoal 123')
  await clickText('.u-chip', 'teste'); if ((await count('[data-lib]')) !== 1) throw new Error('filtro etiqueta')
  await clickText('[data-lib] button', 'Sortear')
  const p = await page.$eval('[data-testid=spin-preview]', (e) => e.innerText); if (!/^(Bom dia|Boa tarde) pessoal 123$/.test(p)) throw new Error(p)
})
await step('Biblioteca: duplicar, buscar e excluir com confirmação', async () => {
  await go('library'); await clickText('.u-chip', 'teste'); await clickText('[data-lib] button', 'Duplicar'); await expect('Teste (cópia)')
  await clickText('.u-chip', 'Todas'); await type('.toolbar input', 'cópia'); await sleep(200)
  if ((await count('[data-lib]')) !== 1) throw new Error('busca: ' + (await count('[data-lib]')))
  await clickText('[data-lib] button', 'Excluir'); await expect('Excluir conteúdo'); await clickText('.modal button', 'Excluir')
  if ((await count('[data-lib]')) !== 0) throw new Error('não excluiu')
})
await step('Biblioteca: exportar e importar JSON', async () => {
  await go('library'); const before = await count('[data-lib]')
  const json = JSON.parse(await captureDownload(() => clickText('button', 'Exportar JSON')))
  if (json.format !== 'adspilot.library.v1' || !json.items.some((i) => i.text.includes('pessoal 123'))) throw new Error('export: ' + JSON.stringify(json).slice(0, 120))
  await uploadJSON('[data-testid=lib-import]', { format: 'adspilot.library.v1', items: [{ title: 'Importado', text: 'Veio do arquivo', tags: ['importado'] }] })
  await expect('Veio do arquivo'); if ((await count('[data-lib]')) !== before + 1) throw new Error('import')
  await uploadJSON('[data-testid=lib-import]', { nada: 1 }); if (!(await toastText()).includes('não é uma biblioteca')) throw new Error(await toastText())
})
await step('Biblioteca: Usar leva ao publicador com o item escolhido', async () => {
  await go('library'); await clickText('.u-chip', 'teste'); await clickText('[data-lib] button', 'Usar'); await sleep(900)
  const seg = await page.$eval('.u-seg button.on', (b) => b.innerText); if (seg !== 'Da biblioteca') throw new Error(seg)
  await expect('pessoal 123')
})
await step('Publicar: item da biblioteca com spintax em 2 páginas, progresso e link do post', async () => {
  await setValue('input[aria-label="Intervalo"]', '0')
  const boxes = await page.$$('.u-pages input'); await boxes[0].click(); await boxes[1].click(); await sleep(200)
  await clickText('button', 'Publicar em 2'); await sleep(1500)
  if ((await count('.u-progress li[data-status=ok]')) !== 2) throw new Error('ok: ' + (await count('.u-progress li[data-status=ok]')))
  if ((await count('.u-progress a')) !== 2) throw new Error('links')
  const c = await page.$$eval('.u-progress li', (l) => l.map((x) => x.innerText).join(' ')); if (!/(Bom dia|Boa tarde) pessoal 123/.test(c)) throw new Error(c)
})
await step('Publicar: agendamento entre 10 min e 30 dias', async () => {
  await go('publisher'); await type('textarea', 'x'); await page.click('.u-pages input')
  await setValue('input[type=datetime-local]', '2020-01-01T10:00'); await expect('pelo menos 10 minutos')
  await clickText('button', 'Agendar'); if (!(await toastText()).includes('10 minutos')) throw new Error('sem aviso: ' + (await toastText()))
  const p = (n) => String(n).padStart(2, '0'); const f = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  await setValue('input[type=datetime-local]', f(new Date(Date.now() + 40 * 86400e3))); await expect('no máximo 30 dias')
  await setValue('input[type=datetime-local]', f(new Date(Date.now() + 2 * 86400e3))); await expect('Será agendado para')
  await setValue('input[aria-label="Intervalo"]', '0'); await clickText('button', 'Agendar em 1'); await sleep(1200)
  await expect('Agendado para')
})
await step('Publicar: parar no meio e repetir só as que falharam', async () => {
  await go('publisher'); await type('textarea', '{Oi|Olá} pessoal'); await setValue('input[aria-label="Intervalo"]', '2')
  await clickText('button', 'Todas'); await clickText('button', 'Publicar em 3'); await sleep(700)
  await clickText('button', 'Parar'); await sleep(1500)
  const stopped = await count('.u-progress li[data-status=stopped]'); if (stopped < 1) throw new Error('nada parado')
  await clickText('button', 'Repetir só as que falharam'); await sleep(stopped * 2200 + 800)
  if ((await count('.u-progress li[data-status=ok]')) !== 3) throw new Error('após repetir: ' + (await count('.u-progress li[data-status=ok]')))
})

const result = () => valueOf('textarea[aria-label=Resultado]')
await step('Texto: duplicadas, ordenar, prefixo, desfazer e contadores', async () => {
  await go('text'); await page.type('textarea[aria-label=Entrada]', 'b\na\nb\n\nc')
  await clickText('.ops button', 'Remover duplicadas'); let out = await result(); if (out !== 'b\na\n\nc') throw new Error('dedupe: ' + JSON.stringify(out))
  await clickText('.ops button', 'Remover linhas vazias'); await clickText('.ops button', 'Ordenar A→Z')
  out = await result(); if (out !== 'a\nb\nc') throw new Error('sort: ' + JSON.stringify(out))
  await type('input[placeholder=prefixo]', '>'); await clickText('button', 'Adicionar em cada linha')
  out = await result(); if (out !== '>a\n>b\n>c') throw new Error('prefixo: ' + JSON.stringify(out))
  await clickText('button', 'Desfazer'); out = await result(); if (out !== 'a\nb\nc') throw new Error('desfazer: ' + JSON.stringify(out))
  const stats = await page.$$eval('.u-stats', (s) => s.map((x) => x.innerText)); if (!stats[0].includes('5 linhas') || !stats[1].includes('3 linhas')) throw new Error(stats.join(' / '))
})
await step('Texto: extrair, substituir com regex, filtrar, comparar, blocos e baixar .txt', async () => {
  await go('text'); await page.type('textarea[aria-label=Entrada]', 'ana@x.example 123\nbob@y.example 456\nana@x.example 123\nsem email')
  await clickText('.u-tabs button', 'Extrair por padrão'); await clickText('.u-params button', 'Extrair')
  let out = await result(); if (out !== 'ana@x.example\nbob@y.example') throw new Error('extrair: ' + JSON.stringify(out))
  await clickText('button', 'Recomeçar'); await clickText('.u-tabs button', 'Localizar e substituir')
  await type('input[placeholder=localizar]', '(\\w+)@'); await type('input[placeholder="substituir por"]', '$1 em '); await clickText('.u-check', 'Expressão regular')
  await clickText('.u-params button', 'Substituir'); out = await result(); if (!out.startsWith('ana em x.example 123')) throw new Error('regex: ' + JSON.stringify(out))
  await clickText('button', 'Recomeçar'); await clickText('.u-tabs button', 'Filtrar linhas'); await type('.u-params input', 'ana')
  await clickText('.u-params button', 'Remover linhas'); out = await result(); if (out !== 'bob@y.example 456\nsem email') throw new Error('filtrar: ' + JSON.stringify(out))
  await clickText('.u-tabs button', 'Comparar listas'); await page.type('textarea[aria-label="Lista B"]', 'sem email\nnovo')
  await clickText('.u-params button', 'Só em B'); out = await result(); if (out !== 'novo') throw new Error('comparar: ' + JSON.stringify(out))
  const txt = await captureDownload(() => clickText('button', 'Baixar .txt')); if (txt !== 'novo') throw new Error('txt: ' + txt)
  await clickText('button', 'Recomeçar'); await setValue('input[aria-label="Linhas por bloco"]', '2'); await expect('2 bloco(s)')
})
await step('Extrair IDs: links conhecidos, pfbid e nome de usuário', async () => {
  await go('uid')
  await page.type('textarea', 'https://www.facebook.com/profile.php?id=100012345678901\nhttps://www.facebook.com/groups/123456789012345\nhttps://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321&selected_campaign_ids=120200000000001\nhttps://www.facebook.com/minhaloja\nhttps://business.facebook.com/settings/?business_id=555666777\nhttps://www.facebook.com/lojaaurora/posts/pfbid02abc')
  await sleep(300); for (const s of ['100012345678901', '123456789012345', 'act_987654321', '120200000000001', '555666777', 'nome de usuário', 'precisa da API', 'Perfis de pessoas não são resolvidos']) await expect(s)
})
await step('Extrair IDs: resolver pela API com erro por linha e exportar CSV', async () => {
  await clickText('button', 'Resolver pela API'); await sleep(1500)
  await expect('Loja Aurora (resolvido pela API)'); await expect('pg_1'); await expect('não resolvido')
  const csv = await captureDownload(() => clickText('button', 'Exportar CSV')); if (!csv || !csv.includes('tipo;id;origem;observacao') || !csv.includes('act_987654321')) throw new Error('csv: ' + String(csv).slice(0, 80))
})
await step('Configurações: salvar modo real sem token mostra aviso', async () => {
  await go('settings'); await page.click('.switch'); await clickText('button', 'Salvar'); await go('overview'); await expect('Falta o token')
  await go('settings'); await page.click('.switch'); await clickText('button', 'Salvar')
})
await step('Configurações: verificar token lista permissões e o que falta por módulo', async () => {
  await go('settings'); await clickText('button', 'Verificar'); await sleep(800)
  await expect('Conectado como Conta demonstração'); await expect('pages_manage_metadata'); await expect('recusada')
  const m = await page.$eval('[data-module="Minhas páginas"]', (e) => e.innerText); if (!m.includes('falta pages_manage_metadata')) throw new Error(m)
  const a = await page.$eval('[data-module="Mensagens"]', (e) => e.innerText); if (!a.includes('pronto')) throw new Error(a)
})
await step('Configurações: tema escuro e cor de destaque aplicam na hora e persistem', async () => {
  await go('settings'); await page.click('[data-theme-mode=dark]'); await sleep(200)
  const v = () => page.evaluate(() => ({ scheme: document.documentElement.dataset.scheme, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), brand: getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() }))
  let s = await v(); if (s.scheme !== 'dark' || s.bg !== '#0d1117') throw new Error(JSON.stringify(s))
  await page.click('.u-swatch[aria-label=Violeta]'); await sleep(100)
  await go('overview'); s = await v(); if (s.scheme !== 'dark' || s.bg !== '#0d1117' || s.brand !== '#7b5cff') throw new Error('após recarregar: ' + JSON.stringify(s))
  await go('settings'); await page.click('[data-theme-mode=light]'); await sleep(100); s = await v(); if (s.bg !== '#f5f6f8') throw new Error(JSON.stringify(s))
  await clickText('button', 'Padrão'); await page.click('[data-theme-mode=system]'); await sleep(100)
})
await step('Configurações: Telegram fica no navegador e "Enviar teste" chama sendMessage', async () => {
  await go('settings'); await type('input[placeholder^="123456"]', '123456:ABC-teste'); await type('input[placeholder^="ex.:"]', '987654')
  await page.click('[aria-label="Ligar aviso no Telegram"]'); await clickText('button', 'Salvar'); await sleep(100)
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('adspilot.notify'))); if (cfg.botToken !== '123456:ABC-teste' || cfg.chatId !== '987654' || !cfg.enabled) throw new Error(JSON.stringify(cfg))
  let hit = null
  const onReq = (r) => {
    if (r.url().startsWith('https://api.telegram.org/')) { hit = { url: r.url(), body: r.postData() }; r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true,"result":{}}' }) }
    else r.continue()
  }
  await page.setRequestInterception(true); page.on('request', onReq)
  try {
    await clickText('button', 'Enviar teste'); await sleep(800); await expect('Mensagem de teste enviada')
    if (!hit || !hit.url.endsWith('/bot123456:ABC-teste/sendMessage') || !hit.body.includes('chat_id=987654')) throw new Error(JSON.stringify(hit))
  } finally { page.off('request', onReq); await page.setRequestInterception(false) }
  await page.evaluate(() => localStorage.removeItem('adspilot.notify'))
})
await step('Configurações: exportar sem token e importar mantendo o token atual', async () => {
  await go('settings'); await type('textarea', 'TOKEN_SECRETO_E2E'); await clickText('button', 'Salvar')
  const raw = await captureDownload(() => clickText('button', 'Exportar JSON'))
  const b = JSON.parse(raw); if (raw.includes('TOKEN_SECRETO_E2E') || b.format !== 'adspilot.backup.v1' || !b.data['adspilot.settings']) throw new Error('export: ' + raw.slice(0, 160))
  b.data['adspilot.library'] = [{ id: 'bk1', title: 'Do backup', text: 'Item que veio do backup', tags: [] }]
  await uploadJSON('[data-testid=backup-import]', b); await sleep(1500)
  const tok = await page.evaluate(() => JSON.parse(localStorage.getItem('adspilot.settings')).token); if (tok !== 'TOKEN_SECRETO_E2E') throw new Error('token: ' + tok)
  await go('library'); await expect('Item que veio do backup')
})
await step('Configurações: apagar dados locais pede confirmação própria', async () => {
  await go('settings'); await clickText('button', 'Apagar dados locais'); await expect('Apagar dados locais?'); await clickText('.modal button', 'Cancelar')
  if (!(await page.evaluate(() => localStorage.getItem('adspilot.library')))) throw new Error('apagou ao cancelar')
  await clickText('button', 'Apagar dados locais'); await clickText('.modal button', 'Apagar tudo'); await sleep(1500)
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('adspilot.'))); if (keys.length) throw new Error('sobrou: ' + keys.join(','))
})
await step('Modo real com token inválido mostra erro da API (sem travar)', async () => {
  await go('settings'); await page.click('.switch'); await page.type('textarea', 'TOKEN_INVALIDO'); await clickText('button', 'Salvar')
  await go('accounts'); await sleep(2500)
  const t = await text(); if (!t.includes('Erro')) throw new Error('sem mensagem de erro: ' + t.slice(0, 200))
  await page.evaluate(() => localStorage.clear())
})
// passos por módulo: tests/e2e/<nome>.steps.mjs → export default async (h) => { await h.step(...) }
{
  const { readdirSync } = await import('node:fs')
  const dir = new URL('./e2e/', import.meta.url)
  const h = { page, step, go, expect, clickText, type, sleep, text, gridRows, selCount, toastText, waitRun, errors }
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.steps.mjs')).sort()) {
    if (ONLY && f !== `${ONLY}.steps.mjs`) continue
    inModule = true
    try { await page.setViewport({ width: 1400, height: 900 }); await (await import(new URL(f, dir))).default(h) }
    catch (e) { results.push(['FALHOU', `${f} (arquivo de passos)`, e.message]) }
    inModule = false
  }
}

await step('Celular (390px): menu abre', async () => {
  await page.setViewport({ width: 390, height: 800 }); await go('overview'); await clickText('button', '☰'); await sleep(300)
  const open = await page.$eval('.shell', (s) => s.classList.contains('menu-open')); if (!open) throw new Error('menu fechado')
  const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 400) throw new Error('página mais larga que a tela: ' + w)
})

for (const r of results) console.log(r[0].padEnd(7), r[1], r[2] ? '→ ' + r[2] : '')
console.log(`\n${results.filter((r) => r[0] === 'OK').length}/${results.length} OK`)
await browser.close()
