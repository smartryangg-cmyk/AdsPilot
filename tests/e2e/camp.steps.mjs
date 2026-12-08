// Passos de tela: Campanhas / Conjuntos / Anúncios.
export default async function ({ page, step, go, expect, clickText, sleep, text, gridRows, toastText, waitRun }) {
  const PERIOD = 'select[aria-label="Período das métricas"]'
  const rowTexts = () => page.$$eval('.g-table tbody tr', (rows) => rows.map((r) => r.innerText.replace(/ /g, ' ')))
  const check = async (...idx) => { const boxes = await page.$$('.g-table tbody input[type=checkbox]'); for (const i of idx) await boxes[i].click(); await sleep(150) }
  const toggle = async (id) => { await page.click(`[data-util=${id}] .switch`); await sleep(200) }

  await step('Campanhas: grade com todas as contas e abas trocam', async () => {
    await page.evaluate(() => localStorage.removeItem('adspilot.camp.period'))
    await go('camp'); await expect('Coleção Verão'); await expect('Prisma — Perpétuo')
    if ((await gridRows()) !== 7) throw new Error('campanhas: ' + (await gridRows()))
    await clickText('.m-tabs a', 'Conjuntos'); await sleep(900)
    if ((await page.evaluate(() => location.hash)) !== '#/adsets') throw new Error('hash')
    await expect('Lookalike 1% compradores')
    if ((await gridRows()) !== 5) throw new Error('conjuntos: ' + (await gridRows()))
    await clickText('.m-tabs a', 'Anúncios'); await sleep(900)
    await expect('Vídeo UGC 15s'); await expect('Mulheres 25-44')
    if ((await gridRows()) !== 5) throw new Error('anúncios: ' + (await gridRows()))
    await clickText('.m-tabs a', 'Campanhas'); await sleep(900); await expect('Advantage+ Catálogo')
  })

  await step('Campanhas: período muda os números e fica salvo', async () => {
    await go('camp'); await expect('R$ 742,30')
    await page.select(PERIOD, 'last_30d'); await sleep(1200)
    const t = await text(); if (t.includes('R$ 742,30')) throw new Error('gasto não mudou')
    await go('adsets')
    const v = await page.$eval(PERIOD, (s) => s.value); if (v !== 'last_30d') throw new Error('período não persistiu: ' + v)
    await page.select(PERIOD, 'today'); await sleep(1200)
    await page.select(PERIOD, 'last_7d'); await sleep(1200); await expect('R$ 401,20')
  })

  await step('Campanhas: pausar 2 campanhas e ver o status mudar', async () => {
    await go('camp'); await check(0, 1)
    await toggle('pausar')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    const t = await toastText(); if (!t.includes('Pausar campanhas: CONCLUÍDO 2')) throw new Error('resumo: ' + t)
    const rows = await rowTexts()
    if (!rows[0].includes('Pausado') || !rows[1].includes('Pausado')) throw new Error('status: ' + rows.slice(0, 2).join(' / '))
    if (rows[3].includes('Pausado')) throw new Error('pausou linha não marcada')
    await toggle('pausar')
  })

  await step('Campanhas: alterar orçamento (+20%)', async () => {
    await go('camp'); await check(0)
    await toggle('orcamento')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    await expect('R$ 150,00 → R$ 180,00/dia')
    const rows = await rowTexts(); if (!rows[0].includes('R$ 180,00')) throw new Error('orçamento na grade: ' + rows[0])
    await toggle('orcamento')
  })

  await step('Campanhas: duplicar e ver a cópia ao atualizar', async () => {
    await go('camp'); await check(0)
    await toggle('duplicar')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    await expect('1 cópia(s)')
    await clickText('button', 'Atualizar dados'); await sleep(1200)
    if ((await gridRows()) !== 8) throw new Error('linhas após duplicar: ' + (await gridRows()))
    await expect('Coleção Verão — ABO — Cópia')
    await toggle('duplicar')
  })

  await step('Conjuntos: excluir pede confirmação', async () => {
    await go('adsets'); await check(1)
    await toggle('excluir')
    await clickText('button', 'Iniciar'); await expect('Confirmar execução')
    await clickText('.modal button', 'Cancelar')
    await toggle('excluir')
  })
}
