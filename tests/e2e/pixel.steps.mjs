// Passos de tela: Pixels
export default async function ({ page, step, go, expect, clickText, sleep, gridRows, toastText, waitRun }) {
  // texto da célula da coluna `title` na linha que contém `rowText`
  const cell = (rowText, title) => page.evaluate((rowText, title) => {
    const heads = [...document.querySelectorAll('.g-table thead th')].map((h) => h.innerText.trim().toUpperCase())
    const i = heads.findIndex((h) => h.startsWith(title.toUpperCase()))
    const tr = [...document.querySelectorAll('.g-table tbody tr')].find((r) => r.innerText.includes(rowText))
    return i < 0 || !tr ? null : tr.children[i]?.innerText.trim()
  }, rowText, title)
  const check = (rowText) => page.evaluate((rowText) => {
    const tr = [...document.querySelectorAll('.g-table tbody tr')].find((r) => r.innerText.includes(rowText))
    tr.querySelector('input[type=checkbox]').click()
  }, rowText)

  // a carga faz várias chamadas (com latência simulada): espera a grade preencher
  const open = async () => {
    await go('pixels')
    for (let i = 0; i < 40 && !(await gridRows()); i++) await sleep(200)
    await sleep(200)
  }

  await step('Pixels: grade carrega com situação e eventos', async () => {
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('pixels')) localStorage.removeItem(k) })
    await open(); await expect('Pixel Loja Aurora'); await expect('Nunca disparou'); await expect('Sem eventos recentes')
    if ((await gridRows()) !== 6) throw new Error('linhas: ' + (await gridRows()))
    const n = await cell('Pixel Loja Aurora', 'Qtde. de contas'); if (n !== '2') throw new Error('contas: ' + n)
  })

  await step('Pixels: filtro por situação', async () => {
    await open()
    await page.select('.g-toolbar select', 'nunca'); await sleep(200)
    if ((await gridRows()) !== 1) throw new Error('nunca: ' + (await gridRows()))
    await expect('Pixel Aurora — Blog')
    await page.select('.g-toolbar select', 'ativo'); await sleep(200)
    if ((await gridRows()) !== 3) throw new Error('ativo: ' + (await gridRows()))
    await clickText('button', 'Limpar filtros'); await sleep(200)
    if ((await gridRows()) !== 6) throw new Error('limpar: ' + (await gridRows()))
  })

  await step('Pixels: compartilhar com contas muda a coluna', async () => {
    await open(); await check('Pixel Loja Aurora'); await sleep(150)
    await page.click('[data-util=compartilhar-contas] .switch'); await sleep(200)
    await page.type('[data-util=compartilhar-contas] textarea', 'act_1003')
    await clickText('button', 'Iniciar'); await waitRun(); await sleep(300)
    await expect('Compartilhado com 1 conta(s)')
    const n = await cell('Pixel Loja Aurora', 'Qtde. de contas'); if (n !== '3') throw new Error('contas depois: ' + n)
    const t = await toastText(); if (!t.includes('CONCLUÍDO 1')) throw new Error('resumo: ' + t)
    await page.click('[data-util=compartilhar-contas] .switch')
  })

  await step('Pixels: utilitário perigoso pede confirmação', async () => {
    await open(); await check('Pixel Loja Aurora'); await sleep(150)
    await page.click('[data-util=remover-contas] .switch'); await sleep(250)
    await clickText('button', 'Iniciar'); await expect('Confirmar execução'); await expect('difícil de desfazer')
    await clickText('.modal button', 'Cancelar')
    await page.click('[data-util=remover-contas] .switch')
  })
}
