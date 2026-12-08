// Utilitários de campanhas, conjuntos e anúncios (Marketing API oficial).
import { fatal, fmtMoney } from '../shared.js'
import { BID_OPTIONS, BID_STRATEGIES, PERIODS, fetchInsights, period, periodLabel } from './metrics.js'

// level: { key: 'campaign'|'adset'|'ad', one: 'campanha', many: 'campanhas', fem: true }
const art = (L) => (L.fem ? 'a' : 'o')

async function readStatus(ctx, row) {
  // depois de mudar o status, a entrega real vem da Meta (pode ficar "em análise", "conta com problema" etc.)
  const s = await ctx.api.get(row.id, { fields: 'status,effective_status' }, { signal: ctx.signal })
  return { status: s.status, effective_status: s.effective_status }
}

async function setStatus(ctx, row, status) {
  await ctx.api.post(row.id, { status }, { signal: ctx.signal })
  return readStatus(ctx, row)
}

const periodField = { id: 'periodo', type: 'select', label: 'Período avaliado', default: 'grade', options: [{ value: 'grade', label: 'O mesmo da grade' }, ...PERIODS.filter((p) => p.value !== 'maximum')] }
const presetOf = (cfg) => (cfg.periodo && cfg.periodo !== 'grade' ? cfg.periodo : period.get())
const toCents = (v) => Math.round(Number(v) * 100)
const filled = (v) => v !== '' && v !== undefined && v !== null && !Number.isNaN(Number(v))

// métricas na hora da execução; atualiza a linha se o período for o da grade
async function liveMetrics(ctx, row, cfg) {
  const preset = presetOf(cfg)
  const ins = await fetchInsights(ctx.api, row.id, preset, row.objective, { signal: ctx.signal })
  if (preset === row.period) ctx.patch({ ins })
  return { ins, preset }
}

// ----- datas -----
// aceita dd/mm/aaaa, dd/mm/aaaa hh:mm ou ISO
export function parseDate(text) {
  const t = String(text || '').trim()
  if (!t) return null
  const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (br) {
    const d = new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]), Number(br[4] || 0), Number(br[5] || 0))
    return d.getDate() === Number(br[1]) && d.getMonth() === Number(br[2]) - 1 ? d : null
  }
  const d = new Date(t)
  return /^\d{4}-\d{2}-\d{2}/.test(t) && !Number.isNaN(d.getTime()) ? d : null
}
const fmtDate = (d) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function statusUtils(L) {
  return [
    {
      id: 'ativar', title: `Ativar ${L.many}`, group: 'Status',
      description: `Liga ${L.fem ? 'as' : 'os'} ${L.many} selecionad${art(L)}s.`,
      guide: `Muda o status para **Ativo**. A entrega real depende também ${L.key === 'campaign' ? 'dos conjuntos e anúncios' : L.key === 'adset' ? 'da campanha e dos anúncios' : 'da campanha e do conjunto'} e da situação da conta.\n\nDepois de ativar, a coluna Entrega mostra o que a Meta informa (ex.: “Em análise”).`,
      fields: [],
      async run(ctx, row) {
        if (row.status === 'ACTIVE') ctx.skip('Já está ativo')
        if (row.status === 'ARCHIVED' || row.status === 'DELETED') throw fatal(`${L.one[0].toUpperCase() + L.one.slice(1)} arquivad${art(L)} ou excluíd${art(L)} não pode ser ativad${art(L)}`)
        const patch = await setStatus(ctx, row, 'ACTIVE')
        return { message: patch.effective_status === 'ACTIVE' ? 'Ativado' : `Ativado · entrega: ${patch.effective_status}`, patch }
      },
    },
    {
      id: 'pausar', title: `Pausar ${L.many}`, group: 'Status',
      description: `Pausa ${L.fem ? 'as' : 'os'} ${L.many} selecionad${art(L)}s.`,
      guide: 'Muda o status para **Pausado**. Nada é apagado: dá para ativar de novo quando quiser.',
      fields: [],
      async run(ctx, row) {
        if (row.status === 'PAUSED') ctx.skip('Já está pausado')
        if (row.status === 'ARCHIVED' || row.status === 'DELETED') ctx.skip(`Arquivad${art(L)} ou excluíd${art(L)}: nada a pausar`)
        const patch = await setStatus(ctx, row, 'PAUSED')
        return { message: 'Pausado', patch }
      },
    },
    {
      id: 'arquivar', title: `Arquivar ${L.many}`, group: 'Status', danger: true,
      description: `Tira ${L.fem ? 'as' : 'os'} ${L.many} da lista ativa, sem apagar o histórico.`,
      guide: `Arquivar para a entrega e esconde ${art(L)} ${L.one} das listas padrão. As métricas continuam disponíveis.\n\nItens arquivados não podem ser editados; só excluídos.`,
      fields: [],
      async run(ctx, row) {
        if (row.status === 'ARCHIVED') ctx.skip('Já está arquivado')
        const patch = await setStatus(ctx, row, 'ARCHIVED')
        return { message: 'Arquivado', patch }
      },
    },
    {
      id: 'excluir', title: `Excluir ${L.many}`, group: 'Status', danger: true,
      description: `Apaga ${L.fem ? 'as' : 'os'} ${L.many} selecionad${art(L)}s${L.key === 'ad' ? '' : ' e tudo que está dentro'}.`,
      guide: `A exclusão **não pode ser desfeita**.${L.key === 'campaign' ? ' Conjuntos e anúncios da campanha vão junto.' : L.key === 'adset' ? ' Os anúncios do conjunto vão junto.' : ''}\n\nPrefira pausar ou arquivar se ainda quiser consultar o histórico.`,
      fields: [],
      async run(ctx, row) {
        if (row.status === 'DELETED') ctx.skip('Já foi excluído')
        await ctx.api.del(row.id, {}, { signal: ctx.signal })
        return { message: 'Excluído', patch: { status: 'DELETED', effective_status: 'DELETED' } }
      },
    },
  ]
}

function renameUtil(L) {
  return {
    id: 'renomear', title: `Renomear ${L.many}`, group: 'Dados',
    description: 'Troca o nome por uma lista, localiza e substitui um trecho, ou acrescenta prefixo e sufixo.',
    guide: '- **Lista**: um nome por linha, distribuído na ordem da grade.\n- **Localizar e substituir**: troca um trecho do nome atual (sem diferenciar maiúsculas).\n- **Prefixo / sufixo**: acrescenta texto no começo ou no fim.\n\nLinhas cujo nome não mudaria são puladas.',
    fields: [
      { id: 'modo', type: 'select', label: 'Como renomear', default: 'lista', options: [{ value: 'lista', label: 'Lista de nomes' }, { value: 'substituir', label: 'Localizar e substituir' }, { value: 'afixo', label: 'Prefixo e sufixo' }] },
      { id: 'nomes', type: 'list', label: 'Nomes novos', listHelp: 'um nome por linha', showIf: (c) => c.modo === 'lista' },
      { id: 'buscar', type: 'text', label: 'Localizar', showIf: (c) => c.modo === 'substituir' },
      { id: 'trocar', type: 'text', label: 'Substituir por', help: 'Vazio = apagar o trecho.', showIf: (c) => c.modo === 'substituir' },
      { id: 'prefixo', type: 'text', label: 'Prefixo', placeholder: '[TESTE] ', showIf: (c) => c.modo === 'afixo' },
      { id: 'sufixo', type: 'text', label: 'Sufixo', placeholder: ' — v2', showIf: (c) => c.modo === 'afixo' },
    ],
    validate: (c) => {
      if (c.modo === 'substituir' && !String(c.buscar || '')) return { buscar: 'Informe o trecho a localizar' }
      if (c.modo === 'afixo' && !c.prefixo && !c.sufixo) return { prefixo: 'Informe prefixo ou sufixo' }
      return {}
    },
    async run(ctx, row, cfg) {
      let name
      if (cfg.modo === 'lista') {
        name = ctx.pick('nomes')
        if (!name) ctx.skip('Sem nome na lista para esta linha')
      } else if (cfg.modo === 'substituir') {
        const re = new RegExp(String(cfg.buscar).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
        if (!re.test(row.name)) ctx.skip('O trecho não aparece no nome')
        name = row.name.replace(re, cfg.trocar || '')
      } else name = `${cfg.prefixo || ''}${row.name}${cfg.sufixo || ''}`
      name = name.replace(/\s+/g, ' ').trim()
      if (!name) throw fatal('O nome ficaria vazio')
      if (name === row.name) ctx.skip('Já tem este nome')
      await ctx.api.post(row.id, { name }, { signal: ctx.signal })
      return { message: `Renomeado para “${name}”`, patch: { name } }
    },
  }
}

function budgetUtil(L) {
  return {
    id: 'orcamento', title: 'Alterar orçamento', group: 'Orçamento e lance',
    description: `Define um valor novo ou aumenta/diminui o orçamento ${L.key === 'campaign' ? 'da campanha' : 'do conjunto'} em % ou em valor.`,
    guide: `Muda o orçamento diário ou total, o que ${art(L)} ${L.one} já usa.\n\n- **Piso** e **teto** limitam o resultado de aumentos e reduções.\n- ${L.key === 'campaign' ? 'Campanhas sem orçamento próprio (orçamento nos conjuntos) são puladas.' : 'Conjuntos de campanhas com orçamento na campanha são pulados.'}\n- Valores na moeda de cada conta. Mudanças acima de 20% de uma vez costumam reiniciar o aprendizado.`,
    fields: [
      { id: 'modo', type: 'select', label: 'Ação', default: 'mais_pct', options: [
        { value: 'fixo', label: 'Definir valor' }, { value: 'mais_pct', label: 'Aumentar em %' }, { value: 'menos_pct', label: 'Diminuir em %' },
        { value: 'mais_valor', label: 'Aumentar em valor' }, { value: 'menos_valor', label: 'Diminuir em valor' }] },
      { id: 'pct', type: 'number', label: 'Percentual', default: 20, min: 0.01, max: 1000, showIf: (c) => c.modo === 'mais_pct' || c.modo === 'menos_pct' },
      { id: 'valor', type: 'money', label: 'Valor (na moeda da conta)', min: 0.01, showIf: (c) => !String(c.modo).endsWith('pct') },
      { id: 'piso', type: 'money', label: 'Piso (opcional)', help: 'O orçamento nunca fica abaixo deste valor.', min: 0 },
      { id: 'teto', type: 'money', label: 'Teto (opcional)', help: 'O orçamento nunca passa deste valor.', min: 0 },
    ],
    validate: (c) => {
      if (!String(c.modo).endsWith('pct') && !(Number(c.valor) > 0)) return { valor: 'Informe um valor maior que zero' }
      if (c.modo === 'menos_pct' && Number(c.pct) >= 100) return { pct: 'Para reduzir, use menos de 100%' }
      if (filled(c.piso) && filled(c.teto) && Number(c.teto) > 0 && Number(c.piso) > Number(c.teto)) return { teto: 'O teto é menor que o piso' }
      return {}
    },
    async run(ctx, row, cfg) {
      const key = Number(row.daily_budget) > 0 ? 'daily_budget' : Number(row.lifetime_budget) > 0 ? 'lifetime_budget' : null
      if (!key) ctx.skip(L.key === 'campaign' ? 'Sem orçamento na campanha (fica nos conjuntos)' : row.campaign_budget ? 'Orçamento fica na campanha' : 'Sem orçamento próprio')
      const cur = Number(row[key])
      const v = toCents(cfg.valor || 0)
      let next = { fixo: v, mais_pct: cur * (1 + Number(cfg.pct) / 100), menos_pct: cur * (1 - Number(cfg.pct) / 100), mais_valor: cur + v, menos_valor: cur - v }[cfg.modo]
      next = Math.round(next)
      const notes = []
      if (filled(cfg.piso) && Number(cfg.piso) > 0 && next < toCents(cfg.piso)) { next = toCents(cfg.piso); notes.push('piso') }
      if (filled(cfg.teto) && Number(cfg.teto) > 0 && next > toCents(cfg.teto)) { next = toCents(cfg.teto); notes.push('teto') }
      if (!(next > 0)) throw fatal('O orçamento ficaria zerado ou negativo; defina um piso')
      const min = Number(row.account?.min_daily_budget || 0)
      if (key === 'daily_budget' && min && next < min) throw fatal(`Abaixo do orçamento diário mínimo da conta (${fmtMoney(min, row.account.currency)})`)
      if (key === 'lifetime_budget' && row.ins?.spend && next < row.ins.spend && row.period === 'maximum') throw fatal('O orçamento total ficaria menor que o já gasto')
      if (next === cur) ctx.skip(`Já está em ${fmtMoney(cur, row.account?.currency)}`)
      await ctx.api.post(row.id, { [key]: String(next) }, { signal: ctx.signal })
      const label = key === 'daily_budget' ? '/dia' : ' total'
      return { message: `${fmtMoney(cur, row.account?.currency)} → ${fmtMoney(next, row.account?.currency)}${label}${notes.length ? ` (${notes.join(', ')})` : ''}`, patch: { [key]: String(next) } }
    },
  }
}

function bidUtil(L) {
  const isSet = L.key === 'adset'
  return {
    id: 'lance', title: isSet ? 'Estratégia e limite de lance' : 'Estratégia de lance', group: 'Orçamento e lance',
    description: isSet ? 'Muda a estratégia de lance do conjunto e o valor do limite ou da meta de custo.' : 'Muda a estratégia de lance de campanhas com orçamento na campanha.',
    guide: isSet
      ? '- **Meta de custo** e **limite de lance** pedem um valor (na moeda da conta).\n- **ROAS mínimo** pede o retorno mínimo (ex.: 2,5).\n\nEm campanhas com orçamento na campanha a estratégia é da campanha: aqui só o valor do conjunto muda.'
      : 'Só vale para campanhas com orçamento na campanha; nas outras a estratégia fica nos conjuntos.\n\nPara **meta de custo** ou **limite de lance**, informe o valor em cada conjunto com “Estratégia e limite de lance” na aba Conjuntos.',
    fields: [
      { id: 'estrategia', type: 'select', label: 'Estratégia', default: 'LOWEST_COST_WITHOUT_CAP', options: BID_OPTIONS },
      ...(isSet ? [
        { id: 'valor', type: 'money', label: 'Valor do limite / meta de custo', min: 0.01, showIf: (c) => c.estrategia === 'COST_CAP' || c.estrategia === 'LOWEST_COST_WITH_BID_CAP' },
        { id: 'roas', type: 'number', label: 'ROAS mínimo', placeholder: '2,5', min: 0.01, showIf: (c) => c.estrategia === 'LOWEST_COST_WITH_MIN_ROAS' },
      ] : []),
    ],
    validate: (c) => {
      if (!isSet) return {}
      if ((c.estrategia === 'COST_CAP' || c.estrategia === 'LOWEST_COST_WITH_BID_CAP') && !(Number(c.valor) > 0)) return { valor: 'Informe o valor' }
      if (c.estrategia === 'LOWEST_COST_WITH_MIN_ROAS' && !(Number(c.roas) > 0)) return { roas: 'Informe o ROAS mínimo' }
      return {}
    },
    async run(ctx, row, cfg) {
      const o = { signal: ctx.signal }
      const label = BID_STRATEGIES[cfg.estrategia]
      if (!isSet) {
        if (!(Number(row.daily_budget) > 0 || Number(row.lifetime_budget) > 0)) ctx.skip('Sem orçamento na campanha: a estratégia fica nos conjuntos')
        if (row.bid_strategy === cfg.estrategia) ctx.skip(`Já usa ${label.toLowerCase()}`)
        await ctx.api.post(row.id, { bid_strategy: cfg.estrategia }, o) // verificar em conta real: troca exige limite nos conjuntos quando a estratégia tem teto
        return { message: `Estratégia: ${label}`, patch: { bid_strategy: cfg.estrategia } }
      }
      const params = {}
      const patch = {}
      if (!row.campaign_budget) { params.bid_strategy = cfg.estrategia; patch.bid_strategy = cfg.estrategia }
      if (cfg.estrategia === 'COST_CAP' || cfg.estrategia === 'LOWEST_COST_WITH_BID_CAP') { params.bid_amount = toCents(cfg.valor); patch.bid_amount = String(params.bid_amount) }
      else if (cfg.estrategia === 'LOWEST_COST_WITH_MIN_ROAS') { params.bid_constraints = { roas_average_floor: Math.round(Number(cfg.roas) * 10000) }; patch.bid_amount = null }
      else if (!row.campaign_budget) patch.bid_amount = null
      if (row.campaign_budget && !params.bid_amount && !params.bid_constraints) ctx.skip('Orçamento na campanha: a estratégia se muda na aba Campanhas')
      if (row.campaign_budget && row.bid_strategy && row.bid_strategy !== cfg.estrategia) throw fatal(`A campanha usa “${BID_STRATEGIES[row.bid_strategy] || row.bid_strategy}”; mude a estratégia na campanha primeiro`)
      await ctx.api.post(row.id, params, o)
      const what = params.bid_amount ? ` · ${fmtMoney(params.bid_amount, row.account?.currency)}` : params.bid_constraints ? ` · ROAS ${Number(cfg.roas).toLocaleString('pt-BR')}` : ''
      return { message: `${row.campaign_budget ? 'Limite' : label}${what}`, patch }
    },
  }
}

const datesUtil = {
  id: 'datas', title: 'Alterar datas de veiculação', group: 'Orçamento e lance',
  description: 'Muda início e término dos conjuntos, remove o término ou prorroga por alguns dias.',
  guide: 'Datas em **dd/mm/aaaa** ou **dd/mm/aaaa hh:mm**, no horário deste computador.\n\n- Conjunto com **orçamento total** precisa de término: não dá para remover.\n- Prorrogar soma dias ao término atual (ou a hoje, se não houver).\n- Conjunto que já começou não muda a data de início.',
  fields: [
    { id: 'inicio_acao', type: 'select', label: 'Início', default: 'manter', options: [{ value: 'manter', label: 'Não alterar' }, { value: 'definir', label: 'Definir data' }] },
    { id: 'inicio', type: 'text', label: 'Nova data de início', placeholder: '15/12/2026 08:00', showIf: (c) => c.inicio_acao === 'definir' },
    { id: 'fim_acao', type: 'select', label: 'Término', default: 'definir', options: [{ value: 'manter', label: 'Não alterar' }, { value: 'definir', label: 'Definir data' }, { value: 'prorrogar', label: 'Prorrogar em dias' }, { value: 'remover', label: 'Remover término' }] },
    { id: 'fim', type: 'text', label: 'Nova data de término', placeholder: '31/12/2026 23:59', showIf: (c) => c.fim_acao === 'definir' },
    { id: 'dias', type: 'number', label: 'Dias a mais', default: 7, min: 1, max: 365, showIf: (c) => c.fim_acao === 'prorrogar' },
  ],
  validate: (c) => {
    const e = {}
    if (c.inicio_acao === 'definir' && !parseDate(c.inicio)) e.inicio = 'Data inválida (dd/mm/aaaa)'
    if (c.fim_acao === 'definir' && !parseDate(c.fim)) e.fim = 'Data inválida (dd/mm/aaaa)'
    if (c.inicio_acao === 'manter' && c.fim_acao === 'manter') e.fim_acao = 'Nada a alterar'
    if (!e.inicio && !e.fim && c.inicio_acao === 'definir' && c.fim_acao === 'definir' && parseDate(c.fim) <= parseDate(c.inicio)) e.fim = 'O término precisa ser depois do início'
    return e
  },
  async run(ctx, row, cfg) {
    const now = Date.now()
    const params = {}
    const patch = {}
    const parts = []
    let start = row.start_time ? new Date(row.start_time) : null
    if (cfg.inicio_acao === 'definir') {
      const d = parseDate(cfg.inicio)
      if (start && start.getTime() <= now) throw fatal('O conjunto já começou: a data de início não muda mais')
      start = d
      params.start_time = d.toISOString(); patch.start_time = params.start_time; parts.push(`início ${fmtDate(d)}`)
    }
    let end = null
    if (cfg.fim_acao === 'definir') end = parseDate(cfg.fim)
    if (cfg.fim_acao === 'prorrogar') {
      const base = row.end_time && new Date(row.end_time).getTime() > now ? new Date(row.end_time) : new Date(now)
      end = new Date(base.getTime() + Number(cfg.dias) * 86400e3)
    }
    if (end) {
      if (end.getTime() <= now) throw fatal('O término precisa ser no futuro')
      if (start && end <= start) throw fatal('O término precisa ser depois do início')
      params.end_time = end.toISOString(); patch.end_time = params.end_time; parts.push(`término ${fmtDate(end)}`)
    }
    if (cfg.fim_acao === 'remover') {
      if (Number(row.lifetime_budget) > 0) throw fatal('Conjunto com orçamento total precisa de data de término')
      if (!row.end_time) { if (!parts.length) ctx.skip('Já está sem término') } else {
        params.end_time = 0 // verificar em conta real: 0 remove o término de conjuntos com orçamento diário
        patch.end_time = null; parts.push('sem término')
      }
    }
    if (!parts.length) ctx.skip('Nada a alterar')
    await ctx.api.post(row.id, params, { signal: ctx.signal })
    return { message: parts.join(' · ').replace(/^./, (c) => c.toUpperCase()), patch }
  },
}

function duplicateUtil(L) {
  const target = L.key === 'adset' ? { id: 'destino', param: 'campaign_id', label: 'ID da campanha de destino (opcional)', help: 'Vazio = mesma campanha.' }
    : L.key === 'ad' ? { id: 'destino', param: 'adset_id', label: 'ID do conjunto de destino (opcional)', help: 'Vazio = mesmo conjunto.' } : null
  const outKey = { campaign: 'copied_campaign_id', adset: 'copied_adset_id', ad: 'copied_ad_id' }[L.key]
  return {
    id: 'duplicar', title: `Duplicar ${L.many}`, group: 'Dados',
    description: `Cria cópias pelo endpoint oficial de cópias, com sufixo no nome e status escolhido.`,
    guide: `Cada ${L.one} selecionad${art(L)} vira uma ou mais cópias.${L.key === 'ad' ? '' : `\n\n- **Copiar o que está dentro** leva ${L.key === 'campaign' ? 'conjuntos e anúncios' : 'os anúncios'} junto.`}\n- **Pausada** é o mais seguro: revise e ative depois.\n\nAs cópias aparecem ao recarregar a lista.`,
    fields: [
      { id: 'quantidade', type: 'number', label: 'Cópias de cada', default: 1, min: 1, max: 10 },
      { id: 'status', type: 'select', label: 'Status das cópias', default: 'PAUSED', options: [{ value: 'PAUSED', label: 'Pausadas' }, { value: 'INHERITED_FROM_SOURCE', label: 'Igual ao original' }] },
      { id: 'sufixo', type: 'text', label: 'Sufixo no nome', default: ' — Cópia' },
      ...(L.key === 'ad' ? [] : [{ id: 'profundo', type: 'checkbox', label: `Copiar ${L.key === 'campaign' ? 'conjuntos e anúncios' : 'os anúncios'} também`, default: true }]),
      ...(target ? [{ id: target.id, type: 'text', label: target.label, help: target.help }] : []),
    ],
    async run(ctx, row, cfg) {
      const qty = Math.max(1, Math.min(10, Number(cfg.quantidade) || 1))
      const params = { status_option: cfg.status }
      if (L.key !== 'ad') params.deep_copy = !!cfg.profundo
      const suffix = String(cfg.sufixo ?? '')
      params.rename_options = suffix ? { rename_suffix: suffix, rename_strategy: L.key === 'ad' ? 'ONLY_TOP_LEVEL_RENAME' : 'DEEP_RENAME' } : { rename_strategy: 'NO_RENAME' }
      if (target && String(cfg[target.id] || '').trim()) params[target.param] = String(cfg[target.id]).trim()
      // cópia profunda síncrona vale até 51 objetos; acima disso a Meta pede o modo assíncrono (lote) — verificar em conta real
      const ids = []
      for (let i = 0; i < qty; i++) {
        if (ctx.signal.aborted) break
        const r = await ctx.api.post(`${row.id}/copies`, params, { signal: ctx.signal })
        const id = r[outKey] || r.id
        ids.push(id)
        ctx.log(`Cópia ${i + 1}: ${id}`)
      }
      return { message: `${ids.length} cópia(s): ${ids.join(', ')}` }
    },
  }
}

function spendRule(L) {
  return {
    id: 'regra-gasto', title: 'Pausar se gastou e não converteu', group: 'Regras',
    description: 'Pausa quem gastou acima de um valor com poucos resultados no período.',
    guide: `Para cada ${L.one}, lê as métricas **na hora da execução** e pausa se:\n\n**gasto > valor** e **resultados < mínimo**.\n\nO valor está na moeda de cada conta. Quem não atende a condição fica como está.`,
    fields: [
      periodField,
      { id: 'gasto', type: 'money', label: 'Gasto acima de', required: true, min: 0.01 },
      { id: 'resultados', type: 'number', label: 'Resultados abaixo de', default: 1, min: 1 },
    ],
    async run(ctx, row, cfg) {
      if (row.status !== 'ACTIVE') ctx.skip('Não está ativo')
      const { ins, preset } = await liveMetrics(ctx, row, cfg)
      const spend = ins?.spend || 0
      const results = ins?.results || 0
      const cur = row.account?.currency
      const desc = `${periodLabel(preset)}: ${fmtMoney(spend, cur)} · ${results} resultado(s)`
      if (!(spend > toCents(cfg.gasto) && results < Number(cfg.resultados))) ctx.skip(`Mantido — ${desc}`)
      const patch = await setStatus(ctx, row, 'PAUSED')
      return { message: `Pausado — ${desc}`, patch }
    },
  }
}

function cpaRule(L) {
  return {
    id: 'regra-cpa', title: 'Ativar ou pausar por custo por resultado', group: 'Regras',
    description: 'Compara o custo por resultado do período com os seus limites e liga ou pausa.',
    guide: `Lê as métricas **na hora da execução**.\n\n- **Pausar** quem está ativo com custo por resultado **acima** do limite (sem resultado conta como acima).\n- **Ativar** quem está pausado com custo por resultado **até** a meta.\n\n**Gasto mínimo** evita decidir com poucos dados.`,
    fields: [
      periodField,
      { id: 'acao', type: 'select', label: 'O que fazer', default: 'ambos', options: [{ value: 'pausar', label: 'Só pausar os caros' }, { value: 'ativar', label: 'Só ativar os baratos' }, { value: 'ambos', label: 'Pausar caros e ativar baratos' }] },
      { id: 'cpa_max', type: 'money', label: 'Pausar se o custo por resultado passar de', min: 0.01, showIf: (c) => c.acao !== 'ativar' },
      { id: 'cpa_meta', type: 'money', label: 'Ativar se o custo por resultado for até', min: 0.01, showIf: (c) => c.acao !== 'pausar' },
      { id: 'gasto_min', type: 'money', label: 'Só decidir com gasto de pelo menos', default: '', min: 0 },
    ],
    validate: (c) => {
      const e = {}
      if (c.acao !== 'ativar' && !(Number(c.cpa_max) > 0)) e.cpa_max = 'Informe o limite'
      if (c.acao !== 'pausar' && !(Number(c.cpa_meta) > 0)) e.cpa_meta = 'Informe a meta'
      if (c.acao === 'ambos' && !e.cpa_max && !e.cpa_meta && Number(c.cpa_meta) > Number(c.cpa_max)) e.cpa_meta = 'A meta para ativar deve ser menor ou igual ao limite para pausar'
      return e
    },
    async run(ctx, row, cfg) {
      if (row.status !== 'ACTIVE' && row.status !== 'PAUSED') ctx.skip('Arquivado ou excluído')
      const wantsPause = cfg.acao !== 'ativar' && row.status === 'ACTIVE'
      const wantsActivate = cfg.acao !== 'pausar' && row.status === 'PAUSED'
      if (!wantsPause && !wantsActivate) ctx.skip(row.status === 'ACTIVE' ? 'Já ativo' : 'Já pausado')
      const { ins, preset } = await liveMetrics(ctx, row, cfg)
      const spend = ins?.spend || 0
      const cur = row.account?.currency
      if (filled(cfg.gasto_min) && spend < toCents(cfg.gasto_min)) ctx.skip(`Gasto baixo para decidir (${fmtMoney(spend, cur)})`)
      const cpa = ins?.results ? ins.cpr : Infinity
      const desc = `${periodLabel(preset)}: ${cpa === Infinity ? 'sem resultado' : `${fmtMoney(cpa, cur)} por resultado`}`
      if (wantsPause && cpa > toCents(cfg.cpa_max)) return { message: `Pausado — ${desc}`, patch: await setStatus(ctx, row, 'PAUSED') }
      if (wantsActivate && cpa !== Infinity && cpa <= toCents(cfg.cpa_meta)) return { message: `Ativado — ${desc}`, patch: await setStatus(ctx, row, 'ACTIVE') }
      return ctx.skip(`Mantido — ${desc}`)
    },
  }
}

const reloadMetrics = {
  id: 'recarregar', title: 'Recarregar métricas', group: 'Consulta',
  description: 'Lê de novo gasto, resultados e demais métricas do período da grade.',
  guide: 'Consulta os Insights só das linhas selecionadas, no período escolhido na barra da grade. Não altera nada.',
  fields: [],
  async run(ctx, row) {
    const preset = period.get()
    const ins = await fetchInsights(ctx.api, row.id, preset, row.objective, { signal: ctx.signal })
    return { message: ins ? `${periodLabel(preset)}: ${fmtMoney(ins.spend, row.account?.currency)} · ${ins.results} resultado(s)` : `${periodLabel(preset)}: sem veiculação`, patch: { ins, period: preset } }
  },
}

export const LEVELS = {
  campaign: { key: 'campaign', one: 'campanha', many: 'campanhas', fem: true },
  adset: { key: 'adset', one: 'conjunto', many: 'conjuntos', fem: false },
  ad: { key: 'ad', one: 'anúncio', many: 'anúncios', fem: false },
}

export const campaignUtilities = [...statusUtils(LEVELS.campaign), renameUtil(LEVELS.campaign), duplicateUtil(LEVELS.campaign), budgetUtil(LEVELS.campaign), bidUtil(LEVELS.campaign), spendRule(LEVELS.campaign), cpaRule(LEVELS.campaign), reloadMetrics]
export const adsetUtilities = [...statusUtils(LEVELS.adset), renameUtil(LEVELS.adset), duplicateUtil(LEVELS.adset), budgetUtil(LEVELS.adset), bidUtil(LEVELS.adset), datesUtil, spendRule(LEVELS.adset), cpaRule(LEVELS.adset), reloadMetrics]
export const adUtilities = [...statusUtils(LEVELS.ad), renameUtil(LEVELS.ad), duplicateUtil(LEVELS.ad), spendRule(LEVELS.ad), cpaRule(LEVELS.ad), reloadMetrics]
