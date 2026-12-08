// Passos de tela: Business Managers.
export default async function ({ page, step, go, expect, clickText, sleep, gridRows, selCount, toastText, waitRun }) {
  const colIndex = (title) => page.$$eval('.g-table thead th', (hs, t) => hs.findIndex((h) => h.innerText.trim().toUpperCase().startsWith(t)), title)
  const cellOf = async (rowName, title) => {
    const i = await colIndex(title)
    return page.$$eval('.g-table tbody tr', (rs, [name, i]) => rs.find((r) => r.innerText.includes(name))?.children[i]?.innerText.trim(), [rowName, i])
  }

  await step('BM: grade carrega com contagens', async () => {
    await go('bm'); await expect('Aurora Comércio'); await expect('Prisma Educação')
    if ((await gridRows()) !== 3) throw new Error('linhas: ' + (await gridRows()))
    await expect('Verificado')
    const inv = await cellOf('Prisma Educação', 'CONVITES PENDENTES'); if (inv !== '2') throw new Error('convites Prisma: ' + inv)
  })

  await step('BM: filtro geral e limpar filtros', async () => {
    await go('bm')
    await page.select('.g-toolbar select', 'sim'); await sleep(200)
    if ((await gridRows()) !== 1) throw new Error('filtro verificação: ' + (await gridRows()))
    await expect('Aurora Comércio')
    await clickText('button', 'Limpar filtros'); await sleep(200)
    if ((await gridRows()) !== 3) throw new Error('após limpar: ' + (await gridRows()))
  })

  await step('BM: convidar pessoas em 1 BM muda o número de convites', async () => {
    await go('bm')
    const before = await cellOf('Vita Saúde', 'CONVITES PENDENTES')
    const rows = await page.$$('.g-table tbody tr')
    for (const r of rows) if ((await r.evaluate((e) => e.innerText)).includes('Vita Saúde')) { await (await r.$('input[type=checkbox]')).click(); break }
    if ((await selCount()) !== '1') throw new Error('seleção: ' + (await selCount()))
    await page.click('[data-util=convidar] .switch'); await sleep(200)
    await page.type('[data-util=convidar] textarea', 'novo1@vita.example\nnovo2@vita.example | admin')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    await expect('2 convite(s) enviado(s)')
    const t = await toastText(); if (!t.includes('Convidar pessoas: CONCLUÍDO 1')) throw new Error('resumo: ' + t)
    const after = await cellOf('Vita Saúde', 'CONVITES PENDENTES')
    if (Number(after) !== Number(before || 0) + 2) throw new Error(`convites ${before} → ${after}`)
    await page.click('[data-util=convidar] .switch')
  })

  await step('BM: utilitário perigoso pede confirmação', async () => {
    await go('bm'); await page.click('.g-table thead input[type=checkbox]'); await sleep(150)
    await page.click('[data-util=remover-pessoas] .switch'); await sleep(250)
    await clickText('button', 'Iniciar'); await expect('Confirmar execução'); await expect('difícil de desfazer')
    await clickText('.modal button', 'Cancelar')
    await page.click('[data-util=remover-pessoas] .switch')
  })
}
