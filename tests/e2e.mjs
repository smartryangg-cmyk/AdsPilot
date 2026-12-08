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
async function step(name, fn) {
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

await step('Campanhas: lista, troca de período e conta', async () => {
  await page.evaluate(() => sessionStorage.clear()); await go('campaigns'); await expect('Coleção Verão'); await expect('Total')
  await page.select('.toolbar select:nth-of-type(2)', 'last_30d'); await sleep(600); await expect('Coleção Verão')
  await page.select('.toolbar select', 'act_1002'); await sleep(800); await expect('Carrinho abandonado')
})
await step('Campanhas: pausar/ativar pelo switch', async () => {
  await page.select('.toolbar select', 'act_1001'); await sleep(800)
  await page.click('tbody tr .switch'); await sleep(800)
  const st = await page.$eval('tbody tr .badge', (b) => b.innerText); if (st !== 'Pausado') throw new Error(st)
  await page.click('tbody tr .switch'); await sleep(800)
})
await step('Campanhas: ação em lote', async () => {
  await page.click('thead input[type=checkbox]'); await sleep(200); await expect('selecionado')
  await clickText('.bulkbar button', 'Pausar'); await sleep(600)
  const st = await page.$$eval('tbody tr .badge', (b) => b.map((x) => x.innerText)); if (st.some((s) => s !== 'Pausado')) throw new Error(st.join(','))
  await page.click('thead input[type=checkbox]'); await clickText('.bulkbar button', 'Ativar'); await sleep(600)
})
await step('Campanhas: editar orçamento', async () => {
  await clickText('button', 'editar'); await expect('Orçamento diário')
  await clickText('.modal button', '+20%'); await clickText('.modal button', 'Salvar'); await sleep(700)
  await expect('R$ 180,00/dia')
})
await step('Campanhas: entrar em conjuntos e anúncios + voltar', async () => {
  await clickText('a.cell-main', '[VENDAS] Coleção'); await sleep(600); await expect('Lookalike 1%')
  await clickText('a.cell-main', 'Mulheres'); await sleep(600); await expect('Vídeo UGC 15s')
  await clickText('.crumbs a', 'Loja Aurora'); await sleep(600); await expect('Advantage+ Catálogo')
})

await step('Pixels: saúde e eventos', async () => {
  await go('pixels'); await expect('Recebendo eventos'); await expect('Parado')
  await clickText('button', 'Ver eventos'); await sleep(500); await expect('Purchase')
})
await step('BMs: lista e pessoas', async () => {
  await go('bms'); await expect('Verificado'); await clickText('button', 'Pessoas'); await sleep(500); await expect('Marina Souza')
})
await step('Páginas: lista e posts', async () => {
  await go('pages'); await expect('Loja Aurora'); await clickText('button', 'Posts recentes'); await sleep(500); await expect('Coleção Verão chegou')
})
await step('Mensagens: abrir, resposta rápida, enviar', async () => {
  await go('inbox'); await clickText('.conv', 'Juliana'); await sleep(500); await expect('pedido #4412')
  await clickText('.quick button', 'Pode me passar'); await page.click('.composer button'); await sleep(500)
  await expect('Pode me passar o número do pedido?')
  await page.click('.inbox-list input[type=checkbox]'); await sleep(200)
  const n = await page.$$eval('.conv', (c) => c.length); if (n !== 3) throw new Error('não lidas: ' + n)
})
await step('Resposta automática: buscar e responder', async () => {
  await go('autoreply'); await clickText('button', 'Buscar comentários'); await sleep(1500)
  await expect('Juliana: “Qual o preço do vestido azul?”'); await expect('Oi Juliana! Te mandamos os valores')
  const t = await text(); if (t.includes('Lindos demais')) throw new Error('comentário sem regra entrou')
  await clickText('button', 'Responder'); await sleep(1500); await expect('0 comentário')
  await clickText('button', 'Buscar comentários'); await sleep(1500); await expect('0 comentário(s)')
})
await step('Resposta automática: nova regra persiste', async () => {
  await clickText('button', 'Nova regra'); const ins = await page.$$('.rule input'); await ins[ins.length - 1].type('tamanho')
  await go('autoreply'); const n = await page.$$eval('.rule', (r) => r.length); if (n !== 4) throw new Error('regras: ' + n)
})
await step('Biblioteca: criar, usar no publicador', async () => {
  await go('library'); await clickText('button', 'Novo conteúdo')
  await type('.modal input', 'Teste'); await type('.modal textarea', 'Texto de teste 123'); await clickText('.modal button', 'Salvar')
  await expect('Texto de teste 123'); await clickText('button', 'Usar'); await sleep(800)
  const v = await page.$eval('textarea', (t) => t.value); if (v !== 'Texto de teste 123') throw new Error(v)
})
await step('Publicar: em 2 páginas', async () => {
  await page.click('.checklist input'); await page.evaluate(() => document.querySelectorAll('.checklist input')[1].click()); await sleep(200)
  await clickText('button', 'Publicar em 2'); await sleep(1500); await expect('publicado')
})
await step('Publicar: agendamento no passado é recusado', async () => {
  await go('publisher'); await type('textarea', 'x'); await page.click('.checklist input')
  await page.$eval('input[type=datetime-local]', (e) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(e, '2020-01-01T10:00'); e.dispatchEvent(new Event('input', { bubbles: true })) })
  await sleep(200); await clickText('button', 'Agendar'); await sleep(500)
  const t = await page.evaluate(() => document.querySelector('.toasts').innerText); if (!t.includes('10 minutos')) throw new Error('sem aviso: ' + t)
})
await step('Texto: duplicadas, ordenar, prefixo, comparar, blocos', async () => {
  await go('text'); await page.type('textarea', 'b\na\nb\n\nc')
  await clickText('.ops button', 'Remover duplicadas'); let out = await page.$$eval('textarea', (t) => t[2].value); if (out !== 'b\na\n\nc') throw new Error('dedupe: ' + JSON.stringify(out))
  await clickText('.ops button', 'Remover linhas vazias'); await clickText('.ops button', 'Ordenar A→Z')
  out = await page.$$eval('textarea', (t) => t[2].value); if (out !== 'a\nb\nc') throw new Error('sort: ' + JSON.stringify(out))
  await type('input[placeholder=prefixo]', '>'); await clickText('button', 'Adicionar em cada linha')
  out = await page.$$eval('textarea', (t) => t[2].value); if (!out.startsWith('>a')) throw new Error('prefixo: ' + JSON.stringify(out))
  await clickText('.ops button', 'Extrair e-mails')
})
await step('Extrair IDs', async () => {
  await go('uid')
  await page.type('textarea', 'https://www.facebook.com/profile.php?id=100012345678901\nhttps://www.facebook.com/groups/123456789012345\nhttps://adsmanager.facebook.com/adsmanager/manage/campaigns?act=987654321\nhttps://www.facebook.com/minhaloja\nhttps://business.facebook.com/settings/?business_id=555666777')
  await sleep(300); await expect('100012345678901'); await expect('123456789012345'); await expect('987654321'); await expect('555666777'); await expect('nome de usuário')
})
await step('Configurações: salvar modo real sem token mostra aviso', async () => {
  await go('settings'); await page.click('.switch'); await clickText('button', 'Salvar'); await go('overview'); await expect('Falta o token')
  await go('settings'); await page.click('.switch'); await clickText('button', 'Salvar')
})
await step('Modo real com token inválido mostra erro da API (sem travar)', async () => {
  await go('settings'); await page.click('.switch'); await page.type('textarea', 'TOKEN_INVALIDO'); await clickText('button', 'Salvar')
  await go('accounts'); await sleep(2500)
  const t = await text(); if (!t.includes('Erro')) throw new Error('sem mensagem de erro: ' + t.slice(0, 200))
  await page.evaluate(() => localStorage.clear())
})
await step('Celular (390px): menu abre', async () => {
  await page.setViewport({ width: 390, height: 800 }); await go('overview'); await clickText('button', '☰'); await sleep(300)
  const open = await page.$eval('.shell', (s) => s.classList.contains('menu-open')); if (!open) throw new Error('menu fechado')
  const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 400) throw new Error('página mais larga que a tela: ' + w)
})

for (const r of results) console.log(r[0].padEnd(7), r[1], r[2] ? '→ ' + r[2] : '')
console.log(`\n${results.filter((r) => r[0] === 'OK').length}/${results.length} OK`)
await browser.close()
