// Utilitários de Pixel (Graph / Marketing API oficial e API de Conversões).
import { matchScope } from '../../core/scope.js'
import { cleanIds, fatal, notes } from '../shared.js'
import { SITUACAO, situacao } from './columns.jsx'
import { PX_FIELDS, PX_ROLES, PX_ROLE_OPTIONS, pickPixel, stats, refreshAccounts, refreshAgencies, refreshPeople, sha256 } from './data.js'

const needBm = (row) => { if (!row.owner_business?.id) throw fatal('Pixel sem BM dono: compartilhamento e pessoas só existem em pixels de BM') }

// roda uma ação para cada item, sem parar no primeiro erro
async function each(ctx, items, fn, label = (i) => i.name || i.id || i) {
  let ok = 0
  const fail = []
  for (const item of items) {
    if (ctx.signal.aborted) break
    try { await fn(item); ok++; ctx.log(`${label(item)}: feito`) } catch (e) { fail.push(`${label(item)}: ${e.message}`); ctx.log(`${label(item)}: ${e.message}`) }
  }
  return { ok, fail }
}
const finish = (res, okText) => {
  if (res.fail.length && !res.ok) throw fatal(res.fail[0])
  if (res.fail.length) throw fatal(`${okText(res.ok)}, ${res.fail.length} falha(s). Primeira: ${res.fail[0]}`)
  return { message: okText(res.ok) }
}
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR')

const EVENTS = ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration', 'Contact', 'Schedule', 'Subscribe']
const AAM_ALL = ['em', 'ph', 'fn', 'ln', 'ge', 'db', 'ct', 'st', 'zp', 'country', 'external_id']

async function copyToClipboard(text) {
  try { if (globalThis.navigator?.clipboard) { await navigator.clipboard.writeText(text); return true } } catch { /* sem permissão */ }
  return false
}

export default [
  {
    id: 'verificar', title: 'Verificar pixels', group: 'Consulta',
    description: 'Lê de novo situação, último disparo e eventos das últimas 24 h e 7 dias.',
    guide: 'Consulta a Meta e atualiza **Situação**, **Último disparo**, **Eventos 24 h / 7 dias**, principais eventos e a correspondência avançada.\n\n- **Ativo**: disparou nas últimas 24 h.\n- **Sem eventos recentes**: já disparou, mas não nas últimas 24 h.\n- **Nunca disparou**: o código ainda não foi instalado ou não recebeu visitas.\n\nNão altera nada no pixel.',
    fields: [],
    async run(ctx, row) {
      const o = { signal: ctx.signal }
      const info = pickPixel(await ctx.api.get(row.id, { fields: PX_FIELDS }, o))
      const st = await stats(ctx.api, row.id, o)
      const patch = { ...info, ...st, last_fired_time: info.last_fired_time || null }
      delete patch.id
      const label = SITUACAO[situacao({ ...row, ...patch })][0]
      return { message: patch.last_fired_time ? `${label} · ${fmt(st.ev24)} evento(s) em 24 h` : label, patch }
    },
  },
  {
    id: 'renomear', title: 'Renomear pixels', group: 'Dados do pixel',
    description: 'Dá um nome novo a cada pixel a partir de uma lista.',
    guide: 'Cole os nomes, um por linha. Cada pixel selecionado recebe um nome, na ordem da grade.\n\nPixel cujo nome novo é igual ao atual é pulado. O ID e o código instalado no site não mudam.',
    fields: [
      { id: 'nomes', type: 'list', label: 'Nomes novos', listHelp: 'um nome por linha' },
      { id: 'numerar', type: 'checkbox', label: 'Acrescentar número em sequência (1, 2, 3…)' },
    ],
    async run(ctx, row, cfg) {
      const base = ctx.pick('nomes')
      if (!base) ctx.skip('Sem nome na lista para este pixel')
      const name = cfg.numerar ? `${base} ${ctx.index + 1}` : base
      if (name === row.name) ctx.skip('Já tem este nome')
      await ctx.api.post(row.id, { name }, { signal: ctx.signal })
      return { message: `Renomeado para “${name}”`, patch: { name } }
    },
  },
  {
    id: 'nota', title: 'Anotar pixels', group: 'Dados do pixel',
    description: 'Grava uma nota sua na coluna Nota. Fica só neste navegador.',
    guide: 'A nota não vai para a Meta: é uma anotação local (cliente, site, situação).\n\nDeixe o texto vazio para apagar a nota dos pixels selecionados.',
    fields: [{ id: 'texto', type: 'text', label: 'Nota', placeholder: 'ex.: loja nova · instalar no checkout' }],
    async run(ctx, row, cfg) {
      const text = String(cfg.texto || '').trim()
      notes.set('pixels', row.id, text)
      return { message: text ? 'Nota gravada' : 'Nota apagada', patch: { note: text } }
    },
  },
  {
    id: 'compartilhar-contas', title: 'Compartilhar com contas de anúncio', group: 'Contas de anúncio',
    description: 'Libera o pixel para outras contas de anúncio usarem em campanhas.',
    guide: 'Cole os IDs das contas, um por linha (com ou sem `act_`). Duplicados são ignorados.\n\nO compartilhamento é feito em nome do **BM dono** do pixel, que precisa ter acesso à conta (própria ou como parceiro).\n\nDepois confira a coluna **Contas compartilhadas**.',
    fields: [{ id: 'contas', type: 'textarea', label: 'IDs das contas de anúncio', required: true, placeholder: 'um por linha; aceita "act_123 | Nome"' }],
    validate: (c) => (cleanIds(c.contas, 'act_').every((id) => /^\d+$/.test(id)) ? {} : { contas: 'Use só números, com ou sem act_' }),
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      const have = new Set((row.accounts || []).map((a) => String(a.id).replace(/^act_/, '')))
      const ids = cleanIds(cfg.contas, 'act_').filter((id) => !have.has(id))
      if (!ids.length) ctx.skip('Já compartilhado com todas as contas da lista')
      const res = await each(ctx, ids, (id) => ctx.api.post(`${row.id}/shared_accounts`, { account_id: id, business: row.owner_business.id }, o), (id) => `act_${id}`)
      if (res.ok) ctx.patch({ accounts: await refreshAccounts(ctx.api, row, o) })
      return finish(res, (n) => `Compartilhado com ${n} conta(s)`)
    },
  },
  {
    id: 'remover-contas', title: 'Remover contas de anúncio', group: 'Contas de anúncio', danger: true,
    description: 'Desfaz o compartilhamento do pixel com contas de anúncio.',
    guide: 'Escolha as contas: todas, por ID ou por nome. As **exceções** nunca são removidas.\n\nA conta que criou o pixel é sempre preservada.\n\nAtenção: campanhas dessas contas que otimizam por este pixel deixam de receber conversões.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais contas', scopeLabel: 'contas de anúncio' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      const current = await refreshAccounts(ctx.api, row, o)
      const owner = row.owner_ad_account?.id
      const scope = cfg.quais?.mode === 'id' ? { ...cfg.quais, text: cleanIds(cfg.quais.text, 'act_').map((x) => `act_${x}`).join('\n') } : cfg.quais
      const targets = matchScope(scope, current).filter((a) => a.id !== owner)
      if (!targets.length) ctx.skip('Nenhuma conta a remover neste pixel')
      const res = await each(ctx, targets, (a) => ctx.api.del(`${row.id}/shared_accounts`, { account_id: String(a.id).replace(/^act_/, ''), business: row.owner_business.id }, o))
      ctx.patch({ accounts: await refreshAccounts(ctx.api, row, o) })
      return finish(res, (n) => `${n} conta(s) removida(s)`)
    },
  },
  {
    id: 'parceiro', title: 'Compartilhar com BM parceiro', group: 'BMs parceiros',
    description: 'Dá a outros BMs (agências, clientes) acesso ao pixel, sem transferir a posse.',
    guide: 'Cole os IDs dos BMs parceiros, um por linha. O pixel continua sendo do BM dono.\n\nO nível define o que o parceiro pode fazer. Depois do compartilhamento, o parceiro ainda precisa atribuir o pixel às próprias contas e pessoas.',
    fields: [
      { id: 'bms', type: 'textarea', label: 'IDs dos BMs parceiros', required: true, placeholder: 'um por linha' },
      { id: 'nivel', type: 'select', label: 'Nível de acesso', default: 'advertise', options: PX_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      const ids = cleanIds(cfg.bms).filter((id) => id !== row.owner_business.id)
      if (!ids.length) ctx.skip('Nenhum BM diferente do dono na lista')
      // POST /{pixel}/agencies — verificar em conta real (parâmetros agency_id, business, permitted_tasks)
      const res = await each(ctx, ids, (agency_id) => ctx.api.post(`${row.id}/agencies`, { agency_id, business: row.owner_business.id, permitted_tasks: PX_ROLES[cfg.nivel].tasks }, o))
      if (res.ok) ctx.patch({ agencies: await refreshAgencies(ctx.api, row, o) })
      return finish(res, (n) => `Compartilhado com ${n} BM(s)`)
    },
  },
  {
    id: 'remover-parceiro', title: 'Remover BM parceiro', group: 'BMs parceiros', danger: true,
    description: 'Encerra o acesso de BMs parceiros ao pixel.',
    guide: 'Escolha os parceiros: todos, por ID ou por nome. As **exceções** são mantidas.\n\nO parceiro perde a visão do pixel na hora, e as contas dele deixam de usá-lo.',
    fields: [{ id: 'quais', type: 'scope', label: 'Quais parceiros', scopeLabel: 'BMs parceiros' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      const targets = matchScope(cfg.quais, await refreshAgencies(ctx.api, row, o))
      if (!targets.length) ctx.skip('Nenhum parceiro a remover neste pixel')
      // DELETE /{pixel}/agencies — verificar em conta real
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/agencies`, { agency_id: p.id, business: row.owner_business.id }, o))
      ctx.patch({ agencies: await refreshAgencies(ctx.api, row, o) })
      return finish(res, (n) => `${n} parceiro(s) removido(s)`)
    },
  },
  {
    id: 'atribuir-pessoas', title: 'Atribuir pessoas', group: 'Pessoas',
    description: 'Dá acesso ao pixel para pessoas do BM dono.',
    guide: 'Cole os IDs de usuário do BM (não o perfil do Facebook), um por linha. Copie-os da tela de BMs.\n\nA pessoa precisa pertencer ao BM dono do pixel. Quem já tem acesso tem o nível atualizado.',
    fields: [
      { id: 'pessoas', type: 'textarea', label: 'IDs de usuário do BM', required: true, placeholder: 'um por linha; aceita "ID | Nome"' },
      { id: 'nivel', type: 'select', label: 'Nível de acesso', default: 'analyze', options: PX_ROLE_OPTIONS },
    ],
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      // POST /{pixel}/assigned_users — verificar em conta real os valores de tasks
      const res = await each(ctx, cleanIds(cfg.pessoas), (user) => ctx.api.post(`${row.id}/assigned_users`, { user, tasks: PX_ROLES[cfg.nivel].tasks, business: row.owner_business.id }, o))
      if (res.ok) ctx.patch({ people: await refreshPeople(ctx.api, row, o) })
      return finish(res, (n) => `${n} pessoa(s) com acesso (${PX_ROLES[cfg.nivel].label.toLowerCase()})`)
    },
  },
  {
    id: 'remover-pessoas', title: 'Remover pessoas', group: 'Pessoas', danger: true,
    description: 'Tira o acesso de pessoas ao pixel. Você nunca é removido.',
    guide: 'Escolha quem sai: todos, por ID ou por nome. As **exceções** nunca são removidas, e seu próprio usuário é sempre preservado.',
    fields: [{ id: 'quem', type: 'scope', label: 'Quem remover', scopeLabel: 'pessoas' }],
    async run(ctx, row, cfg) {
      needBm(row)
      const o = { signal: ctx.signal }
      const targets = matchScope(cfg.quem, await refreshPeople(ctx.api, row, o)).filter((p) => p.id !== row.my_user)
      if (!targets.length) ctx.skip('Ninguém a remover neste pixel')
      const res = await each(ctx, targets, (p) => ctx.api.del(`${row.id}/assigned_users`, { user: p.id, business: row.owner_business.id }, o))
      ctx.patch({ people: await refreshPeople(ctx.api, row, o) })
      return finish(res, (n) => `${n} pessoa(s) removida(s)`)
    },
  },
  {
    id: 'correspondencia', title: 'Correspondência avançada automática', group: 'Configuração',
    description: 'Liga ou desliga o envio automático de dados de formulário (com hash) junto dos eventos.',
    guide: 'Com a correspondência avançada automática, o pixel lê campos como e-mail e telefone dos formulários do site, aplica hash no navegador do visitante e envia junto dos eventos, melhorando a atribuição.\n\n**Ligar** ativa todos os campos aceitos (e-mail, telefone, nome, sobrenome, gênero, nascimento, cidade, estado, CEP, país, ID externo).\n\nConfira a política de privacidade do site antes de ligar.',
    fields: [{ id: 'acao', type: 'select', label: 'Ação', default: 'ligar', options: [{ value: 'ligar', label: 'Ligar' }, { value: 'desligar', label: 'Desligar' }] }],
    async run(ctx, row, cfg) {
      const on = cfg.acao === 'ligar'
      if (on === !!row.enable_automatic_matching && (!on || (row.automatic_matching_fields || []).length === AAM_ALL.length)) ctx.skip(on ? 'Já está ligada' : 'Já está desligada')
      const params = on ? { enable_automatic_matching: true, automatic_matching_fields: AAM_ALL } : { enable_automatic_matching: false }
      await ctx.api.post(row.id, params, { signal: ctx.signal })
      return { message: on ? 'Correspondência avançada ligada' : 'Correspondência avançada desligada', patch: { enable_automatic_matching: on, automatic_matching_fields: on ? AAM_ALL : [] } }
    },
  },
  {
    id: 'evento-teste', title: 'Enviar evento de teste (API de Conversões)', group: 'Configuração',
    description: 'Manda um evento pelo servidor para conferir na aba Eventos de teste do Gerenciador de Eventos.',
    guide: 'Abra **Gerenciador de Eventos → pixel → Eventos de teste**, copie o código de teste (ex.: `TEST12345`) e cole aqui.\n\nE-mail e telefone recebem hash **SHA-256 neste navegador** antes do envio; o dado aberto não sai do seu computador. Telefone com DDI (ex.: 5511999990000).\n\nEventos com código de teste não entram nos relatórios.',
    fields: [
      { id: 'codigo', type: 'text', label: 'Código de teste', required: true, placeholder: 'TEST12345' },
      { id: 'evento', type: 'select', label: 'Evento', default: 'PageView', options: EVENTS.map((e) => ({ value: e, label: e })) },
      { id: 'url', type: 'text', label: 'URL da página (opcional)', placeholder: 'https://loja.example/checkout' },
      { id: 'email', type: 'text', label: 'E-mail de teste (opcional)', placeholder: 'cliente@loja.example' },
      { id: 'telefone', type: 'text', label: 'Telefone de teste (opcional)', placeholder: '5511999990000' },
      { id: 'valor', type: 'money', label: 'Valor da compra', showIf: (c) => c.evento === 'Purchase' },
      { id: 'moeda', type: 'text', label: 'Moeda', default: 'BRL', showIf: (c) => c.evento === 'Purchase' },
    ],
    validate: (c) => (c.evento === 'Purchase' && !(Number(c.valor) > 0) ? { valor: 'Informe o valor da compra' } : {}),
    async run(ctx, row, cfg) {
      const user_data = { client_user_agent: globalThis.navigator?.userAgent || 'AdsPilot' }
      const email = String(cfg.email || '').trim().toLowerCase()
      const phone = String(cfg.telefone || '').replace(/\D/g, '')
      if (email) user_data.em = [await sha256(email)]
      if (phone) user_data.ph = [await sha256(phone)]
      const ev = { event_name: cfg.evento, event_time: Math.floor(Date.now() / 1000), action_source: 'website', event_id: `adspilot-teste-${Date.now()}-${ctx.index}`, user_data }
      if (String(cfg.url || '').trim()) ev.event_source_url = cfg.url.trim()
      if (cfg.evento === 'Purchase') ev.custom_data = { value: Number(cfg.valor), currency: String(cfg.moeda || 'BRL').trim().toUpperCase() }
      const r = await ctx.api.post(`${row.id}/events`, { data: [ev], test_event_code: String(cfg.codigo).trim() }, { signal: ctx.signal })
      if (!(r.events_received > 0)) throw fatal('A Meta não confirmou o recebimento do evento')
      return { message: `${cfg.evento} recebido (código ${String(cfg.codigo).trim()})` }
    },
  },
  {
    id: 'criar', title: 'Criar pixel', group: 'Criar',
    description: 'Cria pixels novos nas contas de anúncio (ou BMs) informadas. Roda uma vez, não por linha.',
    guide: 'Escreva um destino por linha: `act_ID | Nome do pixel` ou `ID_do_BM | Nome do pixel`. Sem nome, usa o **nome padrão**.\n\nComo o pixel novo não existe na grade, selecione **qualquer uma** linha: a criação roda uma vez, na primeira linha selecionada; as demais são puladas.\n\nDepois, recarregue a grade para ver os pixels novos.',
    fields: [
      { id: 'destinos', type: 'textarea', label: 'Onde criar', required: true, placeholder: 'act_1002 | Pixel loja nova' },
      { id: 'nome', type: 'text', label: 'Nome padrão', default: 'Pixel AdsPilot' },
    ],
    async run(ctx, row, cfg) {
      if (ctx.index > 0) ctx.skip('A criação roda só na primeira linha selecionada')
      const lines = String(cfg.destinos || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      const seen = new Set()
      const items = []
      for (const l of lines) {
        const [rawId, ...rest] = l.split('|')
        const id = rawId.trim()
        if (!id || seen.has(id)) continue
        seen.add(id)
        items.push({ id, name: rest.join('|').trim() || String(cfg.nome || '').trim() || 'Pixel AdsPilot' })
      }
      if (!items.length) throw fatal('Nenhum destino válido')
      const created = []
      // POST /act_{id}/adspixels ou /{bm}/adspixels (este último: verificar em conta real)
      const res = await each(ctx, items, async (it) => { const r = await ctx.api.post(`${it.id}/adspixels`, { name: it.name }, { signal: ctx.signal }); created.push(`${r.id} em ${it.id}`) }, (it) => it.id)
      if (created.length) ctx.log(`Criados: ${created.join(', ')}. Recarregue a grade para vê-los.`)
      return finish(res, (n) => `${n} pixel(s) criado(s)${created.length ? `: ${created.join(', ')}` : ''}`)
    },
  },
  {
    id: 'codigo', title: 'Copiar código base', group: 'Consulta',
    description: 'Busca o código base de cada pixel e copia todos para a área de transferência.',
    guide: 'Lê o código de instalação (campo `code`) de cada pixel selecionado e copia os códigos juntos, separados por linha em branco.\n\nPara um só pixel, também dá para usar o menu de contexto → Copiar → código base.',
    fields: [],
    prepare: async () => ({ codes: [] }),
    async run(ctx, row, cfg, shared) {
      const r = await ctx.api.get(row.id, { fields: 'code' }, { signal: ctx.signal })
      if (!r.code) throw fatal('A Meta não devolveu o código deste pixel')
      shared.codes.push(`<!-- ${row.name} (${row.id}) -->\n${r.code}`)
      const ok = await copyToClipboard(shared.codes.join('\n\n'))
      return { message: ok ? `Código copiado (${shared.codes.length} no total)` : 'Código obtido; copie pelo menu de contexto', patch: { code: r.code } }
    },
  },
]
