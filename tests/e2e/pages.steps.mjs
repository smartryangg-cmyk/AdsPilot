// Passos de tela: Páginas e Posts (abas do mesmo grupo).
export default async function ({ page, step, go, expect, clickText, sleep, gridRows, toastText, waitRun }) {
  const boxes = () => page.$$('.g-table tbody input[type=checkbox]')
  const rowIndexOf = (txt) => page.$$eval('.g-table tbody tr', (rs, t) => rs.findIndex((r) => r.innerText.includes(t)), txt)

  await step('Páginas: grade carrega com 3 Páginas e colunas', async () => {
    await page.evaluate(() => localStorage.clear())
    await go('pages'); await sleep(600)
    await expect('Minhas páginas'); await expect('Loja Aurora'); await expect('Despublicada'); await expect('@lojaaurora'); await expect('Controle total')
    if ((await gridRows()) !== 3) throw new Error('linhas: ' + (await gridRows()))
    const tabs = await page.$$eval('.m-tabs a', (a) => a.map((x) => x.innerText))
    if (tabs.join('|') !== 'Páginas|Posts') throw new Error('abas: ' + tabs.join('|'))
  })

  await step('Páginas: aba Posts lista publicados e agendados', async () => {
    await clickText('.m-tabs a', 'Posts'); await sleep(1200)
    const h = await page.evaluate(() => location.hash); if (h !== '#/pageposts') throw new Error(h)
    await expect('Black Friday antecipada'); await expect('Agendado'); await expect('Coleção Verão chegou')
    if ((await gridRows()) !== 6) throw new Error('posts: ' + (await gridRows()))
  })

  await step('Páginas: "Publicar post" em 2 Páginas aparece na aba Posts', async () => {
    await go('pages'); await sleep(600)
    const b = await boxes()
    await b[await rowIndexOf('Loja Aurora')].click(); await b[await rowIndexOf('Clínica Vita')].click()
    await page.click('[data-util=publicar-post] .switch'); await sleep(200)
    await page.type('[data-util=publicar-post] textarea', 'Post de teste E2E A\nPost de teste E2E B')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    const t = await toastText(); if (!t.includes('CONCLUÍDO 2')) throw new Error('resumo: ' + t)
    await expect('Publicado (')
    await page.click('[data-util=publicar-post] .switch')
    await clickText('.m-tabs a', 'Posts'); await sleep(1200)
    await expect('Post de teste E2E A'); await expect('Post de teste E2E B')
    if ((await gridRows()) !== 8) throw new Error('posts: ' + (await gridRows()))
  })

  await step('Páginas: excluir post pede confirmação', async () => {
    await go('pageposts'); await sleep(800)
    const b = await boxes(); await b[0].click()
    await page.click('[data-util=excluir] .switch'); await sleep(200)
    await clickText('button', 'Iniciar'); await expect('Confirmar execução'); await expect('difícil de desfazer'); await expect('Excluir posts')
    await clickText('.modal button', 'Cancelar')
    await page.click('[data-util=excluir] .switch')
  })
}
