import { describe, it, expect, beforeEach } from 'vitest'
import { setup, runUtility } from '../harness.js'
import resources from '../../src/resources/pages/index.js'
import { cellText } from '../../src/core/exportData.js'
import { parseWhen, scheduleError, topFields } from '../../src/resources/pages/common.js'

const [pages, posts] = resources
let db, api
beforeEach(() => { ({ db, api } = setup()) })
const run = (id, rows, cfg) => runUtility(pages, id, rows, cfg, { api })
const runPost = (id, rows, cfg) => runUtility(posts, id, rows, cfg, { api })
const pad = (n) => String(n).padStart(2, '0')
const br = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
const inHours = (h) => br(new Date(Date.now() + h * 3600e3))

function checkResource(res, rows) {
  for (const r of rows) for (const c of res.columns) expect(() => cellText(c, r)).not.toThrow()
  for (const r of rows) for (const o of res.copyOptions) expect(() => o.get(r)).not.toThrow()
  for (const r of rows) for (const f of res.filters) for (const o of f.options) expect(typeof f.test(r, o.value)).toBe('boolean')
  for (const r of rows) expect(r.access_token).toBeUndefined()
}

describe('recursos de Páginas', () => {
  it('exporta 2 recursos em abas, com nav só na primeira', () => {
    expect(resources.map((r) => r.id)).toEqual(['pages', 'pageposts'])
    expect(resources.every((r) => r.tabGroup === 'pages')).toBe(true)
    expect(pages.nav).toMatchObject({ group: 'Páginas', label: 'Minhas páginas', order: 10 })
    expect(posts.nav).toBeUndefined()
    for (const r of resources) for (const u of r.unavailable) expect(['api', 'escopo']).toContain(u.reason)
  })
  it('apoio: campos de topo, datas e janela de agendamento', () => {
    expect(topFields('id,business{id,name},reactions.summary(total_count).limit(0)')).toEqual(['id', 'business', 'reactions'])
    expect(parseWhen('31/02/2027 10:00')).toBeNull()
    expect(parseWhen('2027-01-05 09:30').getHours()).toBe(9)
    expect(scheduleError(new Date(Date.now() + 60e3))).toMatch(/10 minutos/)
    expect(scheduleError(new Date(Date.now() + 31 * 864e5))).toMatch(/30 dias/)
    expect(scheduleError(new Date(Date.now() + 3600e3))).toBeNull()
  })
})

describe('Páginas', () => {
  it('carrega as Páginas sem token na linha, com pessoas, parceiros e atividade', async () => {
    const rows = await pages.load(api)
    expect(rows).toHaveLength(3)
    const p1 = rows.find((r) => r.id === 'pg_1')
    expect(p1.people.map((p) => p.id)).toContain('bm_1_me')
    expect(p1.partners.map((p) => p.id)).toEqual(['bm_3'])
    expect(p1.unread).toBe(1)
    expect(p1.my_user).toBe('bm_1_me')
    expect(p1.last_post).toBe(db.get('pg_1_p1').created_time)
    expect(p1.assigned).toBeUndefined()
    const col = (id, r) => cellText(pages.columns.find((c) => c.id === id), r)
    expect(col('role', p1)).toBe('Controle total')
    expect(col('instagram', p1)).toBe('@lojaaurora')
    expect(col('status', rows.find((r) => r.id === 'pg_3'))).toBe('Despublicada')
    expect(col('role', rows.find((r) => r.id === 'pg_2'))).toBe('Editor')
    checkResource(pages, rows)
  })
  it('recarregar informações por grupo', async () => {
    const rows = await pages.load(api)
    db.get('pg_1').fan_count = 1
    const patch = await pages.reloadInfo(api, rows[0], ['dados', 'insights', 'webhooks'])
    expect(patch.fan_count).toBe(1)
    expect(patch.reach_28d).toBe(182340)
    expect(patch.webhooks[0].name).toMatch(/AdsPilot/)
    expect(patch.type).toBeUndefined()
    expect(patch.access_token).toBeUndefined()
  })
  it('verificar: atualiza e marca Página sem acesso', async () => {
    db.get('pg_1').followers_count = 60000
    const loaded = await pages.load(api)
    const ok = await run('verificar', ['pg_1', 'pg_3'])
    expect(ok.state('pg_1').message).toBe('Publicada · 60.000 seguidores')
    expect(ok.state('pg_3').message).toMatch(/^Despublicada/)
    // erro: a Página deixou de existir entre a carga e a execução
    const { startRun } = await import('../../src/core/runner.js')
    db.remove('pg_2')
    const util = pages.utilities.find((u) => u.id === 'verificar')
    const row = { ...loaded.find((x) => x.id === 'pg_2') }
    const res = await startRun({ api, rows: [row], rowId: (x) => x.id, steps: [{ util, cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('pg_2').status).toBe('ERROR')
    expect(row.check_error).toBeTruthy()
    expect(cellText(pages.columns[0], row)).toBe('Sem acesso')
  })
  it('nota local', async () => {
    const r = await run('nota', ['pg_1'], { texto: 'cliente A' })
    expect(r.rows[0].note).toBe('cliente A')
    await run('nota', ['pg_1'], { texto: '' })
  })
  it('alterar informações: distribui listas, para no erro e recusa sem papel', async () => {
    const cfg = {
      on_about: true, about: { text: 'Sobre A\nSobre B' },
      on_website: true, website: { text: 'https://a.example\nftp://ruim' },
      on_emails: true, emails: { text: 'a@a.example\nb@b.example' },
    }
    const r = await run('alterar-info', ['pg_1', 'pg_3'], cfg)
    expect(db.get('pg_1')).toMatchObject({ about: 'Sobre A', website: 'https://a.example', emails: ['a@a.example'] })
    expect(r.state('pg_1').message).toBe('Alterado: sobre, site, e-mail')
    expect(r.state('pg_3').status).toBe('ERROR')
    expect(r.state('pg_3').message).toMatch(/Site inválido/)
    expect(db.get('pg_3').about).toBe('Sobre B') // o que já foi aplicado fica
    expect(r.rows[1].about).toBe('Sobre B')
    const e = await run('alterar-info', ['pg_2'], { on_phone: true, phone: { text: '+55 21 99999-0000' } })
    expect(e.state('pg_2').message).toMatch(/não permite/)
    await expect(run('alterar-info', ['pg_1'], {})).rejects.toThrow(/config inválida/)
  })
  it('publicar e despublicar a Página', async () => {
    let r = await run('visibilidade', ['pg_1', 'pg_3'], { acao: 'despublicar' })
    expect(db.get('pg_1').is_published).toBe(false)
    expect(r.state('pg_3').log.at(-1).level).toBe('skip')
    r = await run('visibilidade', ['pg_3', 'pg_2'], { acao: 'publicar' })
    expect(db.get('pg_3').is_published).toBe(true)
    expect(r.rows[0].is_published).toBe(true)
    expect(r.state('pg_2').log.at(-1).level).toBe('skip')
    db.get('pg_2').is_published = false
    r = await run('visibilidade', ['pg_2'], { acao: 'publicar' })
    expect(r.state('pg_2').status).toBe('ERROR')
  })
  it('publicar post: textos distribuídos, link e agendamento', async () => {
    let r = await run('publicar-post', ['pg_1', 'pg_2', 'pg_3'], { textos: { text: 'Olá A\nOlá B' }, link: 'https://lojaaurora.example/promo' })
    const a = db.all('post', (p) => p.message === 'Olá A')
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ page_id: 'pg_1', link: 'https://lojaaurora.example/promo' })
    expect(db.all('post', (p) => p.message === 'Olá B')[0].page_id).toBe('pg_2')
    expect(r.state('pg_3').log.at(-1).level).toBe('skip')
    expect(r.state('pg_1').message).toMatch(/^Publicado/)
    r = await run('publicar-post', ['pg_1', 'pg_3'], { textos: { text: 'Agendado X', onEnd: 'loop' }, agendar: true, quando: inHours(2), intervalo: 30 })
    const s = db.all('scheduled_post', (p) => p.message === 'Agendado X').sort((x, y) => x.scheduled_publish_time - y.scheduled_publish_time)
    expect(s.map((p) => p.page_id)).toEqual(['pg_1', 'pg_3'])
    expect(s[1].scheduled_publish_time - s[0].scheduled_publish_time).toBe(1800)
    expect(r.state('pg_1').message).toMatch(/^Agendado para/)
    // erro: horário no passado
    r = await run('publicar-post', ['pg_1'], { textos: { text: 'X' }, agendar: true, quando: inHours(-1) })
    expect(r.state('pg_1').status).toBe('ERROR')
    expect(r.state('pg_1').message).toMatch(/10 minutos/)
    await expect(run('publicar-post', ['pg_1'], { textos: { text: 'X' }, agendar: true, quando: 'amanhã' })).rejects.toThrow(/config inválida/)
  })
  it('pessoas do BM: atribuir e remover sem tirar você', async () => {
    let r = await run('pessoas', ['pg_1'], { ids: 'bm_1_u2 | Pedro\nbm_3_u4', papel: 'analyst' })
    expect(db.get('pg_1').assigned.find((a) => a.user === 'bm_1_u2').tasks).toEqual(['ANALYZE'])
    expect(r.state('pg_1').status).toBe('ERROR')
    expect(r.state('pg_1').message).toMatch(/1 pessoa\(s\).*1 falha/)
    r = await run('remover-pessoas', ['pg_1'], { quem: { mode: 'all', text: '', except: '' } })
    expect(db.get('pg_1').assigned.map((a) => a.user)).toEqual(['bm_1_me'])
    expect(r.state('pg_1').message).toBe('2 pessoa(s) removida(s)')
    expect(r.rows[0].people).toHaveLength(1)
    r = await run('remover-pessoas', ['pg_1'], { quem: { mode: 'all' } })
    expect(r.state('pg_1').log.at(-1).level).toBe('skip')
  })
  it('parceiros: compartilhar e remover', async () => {
    let r = await run('parceiro', ['pg_1', 'pg_2'], { bms: 'bm_2\nbm_1\nbm_99', papel: 'advertiser' })
    expect(db.get('pg_1').partners.map((p) => p.id).sort()).toEqual(['bm_2', 'bm_3'])
    expect(r.state('pg_1').message).toMatch(/Compartilhada com 1 BM.*1 falha/) // bm_99 não existe
    expect(r.state('pg_2').status).toBe('ERROR') // sem controle total
    r = await run('remover-parceiro', ['pg_1', 'pg_3'], { quais: { mode: 'name', text: 'prisma' } })
    expect(db.get('pg_1').partners.map((p) => p.id)).toEqual(['bm_2'])
    expect(r.state('pg_1').message).toBe('1 parceiro(s) removido(s)')
    expect(r.state('pg_3').log.at(-1).level).toBe('skip')
  })
  it('webhooks: assinar, cancelar e recusar campo inválido', async () => {
    let r = await run('webhooks', ['pg_3'], { acao: 'assinar', campos: 'feed, messages, mention' })
    expect(db.get('pg_3').subscribed_apps[0].subscribed_fields).toEqual(['feed', 'messages', 'mention'])
    expect(r.rows[0].webhooks[0].name).toMatch(/mention/)
    r = await run('webhooks', ['pg_1', 'pg_2'], { acao: 'cancelar' })
    expect(db.get('pg_1').subscribed_apps).toEqual([])
    expect(r.state('pg_2').log.at(-1).level).toBe('skip')
    r = await run('webhooks', ['pg_1'], { acao: 'assinar', campos: 'feed,inventado' })
    expect(r.state('pg_1').status).toBe('ERROR')
    expect(r.state('pg_1').message).toMatch(/inventado/)
  })
  it('insights de 28 dias', async () => {
    const r = await run('insights', ['pg_1', 'pg_2'])
    expect(r.rows[0]).toMatchObject({ reach_28d: 182340, engagement_28d: 9120 })
    expect(r.state('pg_1').message).toBe('Alcance 182.340 · engajamento 9.120')
    expect(r.state('pg_2').status).toBe('ERROR')
  })
})

describe('Posts das Páginas', () => {
  it('carrega publicados e agendados de todas as Páginas e todas as colunas calculam', async () => {
    const rows = await posts.load(api)
    expect(rows.map((r) => r.id).sort()).toEqual(['pg_1_p1', 'pg_1_p2', 'pg_1_s1', 'pg_2_p1', 'pg_2_p2', 'pg_3_p1'])
    const s = rows.find((r) => r.id === 'pg_1_s1')
    expect(s).toMatchObject({ page_id: 'pg_1', page_name: 'Loja Aurora', is_published: false })
    const col = (id, r) => cellText(posts.columns.find((c) => c.id === id), r)
    expect(col('state', s)).toBe('Agendado')
    expect(col('scheduled', s)).not.toBe('')
    const p = rows.find((r) => r.id === 'pg_1_p1')
    expect(col('comments', p)).toBe('4')
    expect(col('type', p)).toBe('Foto')
    expect(col('type', rows.find((r) => r.id === 'pg_2_p2'))).toBe('Link')
    checkResource(posts, rows)
  })
  it('recarregar números', async () => {
    db.get('pg_1_p1').reactions.summary.total_count = 400
    const r = await runPost('recarregar', ['pg_1_p1'])
    expect(r.state('pg_1_p1').message).toMatch(/^400 reações · 4 comentários · 27 compart/)
    db.remove('pg_2_p1')
    const e = await runUtility(posts, 'recarregar', null, {}, { api })
    expect(e.state('pg_2_p2').status).toBe('FINISHED')
    expect(e.states.has('pg_2_p1')).toBe(false)
  })
  it('editar texto: substituir e lista', async () => {
    let r = await runPost('editar-texto', ['pg_1_p1', 'pg_2_p1'], { modo: 'substituir', de: 'R$199', para: 'R$149' })
    expect(db.get('pg_1_p1').message).toMatch(/R\$149/)
    expect(r.state('pg_2_p1').log.at(-1).level).toBe('skip')
    r = await runPost('editar-texto', ['pg_1_s1', 'pg_3_p1'], { modo: 'novo', textos: { text: 'Novo agendado\nNovo vídeo' } })
    expect(db.get('pg_1_s1').message).toBe('Novo agendado')
    expect(db.get('pg_3_p1').message).toBe('Novo vídeo')
    r = await runPost('editar-texto', ['pg_2_p1'], { modo: 'substituir', de: 'Agende sua avaliação gratuita esta semana.', para: '' })
    expect(r.state('pg_2_p1').status).toBe('ERROR')
  })
  it('ocultar e mostrar', async () => {
    let r = await runPost('ocultar', ['pg_1_p2', 'pg_1_s1'], { acao: 'ocultar' })
    expect(db.get('pg_1_p2').is_hidden).toBe(true)
    expect(r.state('pg_1_s1').log.at(-1).level).toBe('skip')
    expect(cellText(posts.columns[0], r.rows[0])).toBe('Oculto')
    r = await runPost('ocultar', ['pg_1_p2'], { acao: 'mostrar' })
    expect(db.get('pg_1_p2').is_hidden).toBe(false)
    const rows = await posts.load(api)
    db.remove('pg_1_p2')
    const { startRun } = await import('../../src/core/runner.js')
    const util = posts.utilities.find((u) => u.id === 'ocultar')
    const res = await startRun({ api, rows: [rows.find((x) => x.id === 'pg_1_p2')], rowId: (x) => x.id, steps: [{ util, cfg: { acao: 'ocultar' } }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('pg_1_p2').status).toBe('ERROR')
  })
  it('publicar agora e reagendar', async () => {
    let r = await runPost('reagendar', ['pg_1_s1', 'pg_1_p1'], { quando: inHours(5) })
    expect(db.get('pg_1_s1').scheduled_publish_time).toBeGreaterThan(Date.now() / 1000 + 4.9 * 3600)
    expect(r.state('pg_1_p1').log.at(-1).level).toBe('skip')
    r = await runPost('reagendar', ['pg_1_s1'], { quando: inHours(24 * 40) })
    expect(r.state('pg_1_s1').status).toBe('ERROR')
    r = await runPost('publicar-agora', ['pg_1_s1', 'pg_1_p1'])
    expect(db.get('pg_1_s1').type).toBe('post')
    expect(r.state('pg_1_p1').log.at(-1).level).toBe('skip')
    expect(cellText(posts.columns[0], r.rows[0])).toBe('Publicado')
    expect((await posts.load(api)).find((x) => x.id === 'pg_1_s1').is_published).toBe(true)
  })
  it('comentar como a Página', async () => {
    const r = await runPost('comentar', ['pg_1_p1', 'pg_2_p1', 'pg_1_s1'], { textos: { text: 'Obrigado!\nValeu!', onEnd: 'loop' } })
    const c = db.all('comment', (x) => x.message === 'Obrigado!')
    expect(c[0]).toMatchObject({ post_id: 'pg_1_p1', from: { id: 'pg_1', name: 'Loja Aurora' } })
    expect(db.all('comment', (x) => x.message === 'Valeu!')[0].post_id).toBe('pg_2_p1')
    expect(r.rows[0].comments.summary.total_count).toBe(5)
    expect(r.state('pg_1_s1').log.at(-1).level).toBe('skip')
    // erro: post agendado, chamando a API direto
    await expect(api.post('pg_1_s1/comments', { message: 'x' })).rejects.toThrow(/não foi publicado/)
  })
  it('excluir posts (perigoso) leva os comentários', async () => {
    expect(posts.utilities.find((u) => u.id === 'excluir').danger).toBe(true)
    const r = await runPost('excluir', ['pg_1_p1', 'pg_1_s1'])
    expect(db.get('pg_1_p1')).toBeUndefined()
    expect(db.get('pg_1_s1')).toBeUndefined()
    expect(db.all('comment', (c) => c.post_id === 'pg_1_p1')).toHaveLength(0)
    expect(cellText(posts.columns[0], r.rows[0])).toBe('Excluído')
    const again = await runPost('excluir', ['pg_1_p2'])
    expect(again.state('pg_1_p2').status).toBe('FINISHED')
    const { startRun } = await import('../../src/core/runner.js')
    const util = posts.utilities.find((u) => u.id === 'excluir')
    const res = await startRun({ api, rows: [{ id: 'pg_1_p1', page_id: 'pg_1' }], rowId: (x) => x.id, steps: [{ util, cfg: {} }], flow: { useDefaults: false, delay: 0, retry: 0, timeout: 5000, threads: 1 } }).done
    expect(res.states.get('pg_1_p1').status).toBe('ERROR')
  })
})
