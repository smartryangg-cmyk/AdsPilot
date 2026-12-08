// Recurso: Business Managers (Business Management API oficial).
import { mapLimit, myBusinessUsers, notes } from '../shared.js'
import { columns, VERIF, roleLabel } from './columns.js'
import { BM_FIELDS, fetchAssets, fetchPeople } from './data.js'
import utilities from './utilities.js'

const withMe = (bm, me) => {
  bm.my_user = me || null
  bm.my_role = (bm.people || []).find((p) => p.id === bm.my_user)?.role || null
  return bm
}

export default {
  id: 'bm',
  title: 'Business Managers',
  subtitle: 'Verificação, pessoas, convites, contas, Páginas e pixels de cada BM que seu token alcança',
  nav: { group: 'Business', label: 'Business Managers', icon: '▦', order: 10 },
  replaces: 'bms',
  exportName: 'business-managers',
  rowId: (row) => row.id,

  async load(api, { signal } = {}) {
    const [bms, mine] = await Promise.all([api.list('me/businesses', { fields: BM_FIELDS }, { signal }), myBusinessUsers(api)])
    const saved = notes.all('bm')
    await mapLimit(bms, 3, async (bm) => {
      const [people, assets] = await Promise.all([fetchPeople(api, bm, { signal }), fetchAssets(api, bm, { signal })])
      Object.assign(bm, people, assets)
      bm.note = saved[bm.id] || ''
      withMe(bm, mine[bm.id])
    })
    return bms
  },

  reloadGroups: [
    { id: 'dados', title: 'Nome, verificação e dados do BM' },
    { id: 'pessoas', title: 'Pessoas, convites e usuários do sistema' },
    { id: 'ativos', title: 'Contas, parceiros, Páginas e pixels' },
  ],
  async reloadInfo(api, row, groups, { signal } = {}) {
    const all = !groups.length
    const patch = {}
    if (all || groups.includes('dados')) {
      const d = await api.get(row.id, { fields: BM_FIELDS }, { signal })
      for (const k of BM_FIELDS.split(',')) if (k in d) patch[k] = d[k]
    }
    if (all || groups.includes('pessoas')) {
      const p = await fetchPeople(api, row, { signal })
      Object.assign(patch, p, { my_role: (p.people || []).find((x) => x.id === row.my_user)?.role || null })
    }
    if (all || groups.includes('ativos')) Object.assign(patch, await fetchAssets(api, row, { signal }))
    return patch
  },

  columns,
  filters: [
    { id: 'verificacao', title: 'Verificação', options: [{ value: 'sim', label: 'Verificados' }, { value: 'nao', label: 'Não verificados' }], test: (r, v) => (v === 'sim') === (r.verification_status === 'verified') },
    { id: 'papel', title: 'Meu papel', options: [{ value: 'admin', label: 'Sou administrador' }, { value: 'outro', label: 'Não sou administrador' }], test: (r, v) => (v === 'admin') === (r.my_role === 'ADMIN') },
    { id: 'convites', title: 'Convites', options: [{ value: 'com', label: 'Com convites pendentes' }, { value: 'sem', label: 'Sem convites pendentes' }], test: (r, v) => (v === 'com') === ((r.invites || []).length > 0) },
    { id: 'contas', title: 'Contas próprias', options: [{ value: 'com', label: 'Com contas próprias' }, { value: 'sem', label: 'Sem contas próprias' }], test: (r, v) => (v === 'com') === ((r.owned_accounts || []).length > 0) },
  ],
  copyOptions: [
    { id: 'idnome', title: 'ID | Nome', get: (r) => `${r.id} | ${r.name}` },
    { id: 'pessoas', title: 'pessoas (ID | Nome)', get: (r) => (r.people || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'emails', title: 'e-mails das pessoas', get: (r) => (r.people || []).map((p) => p.email).filter(Boolean) },
    { id: 'convites', title: 'e-mails com convite pendente', get: (r) => (r.invites || []).map((i) => i.email) },
    { id: 'contas', title: 'contas próprias', get: (r) => (r.owned_accounts || []).map((a) => `${a.id} | ${a.name}`) },
    { id: 'clientes', title: 'contas de clientes', get: (r) => (r.client_accounts || []).map((a) => `${a.id} | ${a.name}`) },
    { id: 'paginas', title: 'Páginas', get: (r) => (r.pages || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'pixels', title: 'pixels', get: (r) => (r.pixels || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'parceiros', title: 'BMs parceiros', get: (r) => (r.partners || []).map((p) => `${p.id} | ${p.name}`) },
    { id: 'link', title: 'link das configurações do BM', get: (r) => r.link || `https://business.facebook.com/settings/?business_id=${r.id}` },
  ],
  utilities,
  unavailable: [
    { title: 'Adicionar cartão ao BM e empurrar cartão para contas', reason: 'escopo', note: 'Dados de cartão não passam pelo AdsPilot; a API oficial não aceita número de cartão. Meios de pagamento se gerenciam na tela de cobrança da Meta.' },
    { title: 'Links de convite em massa, receber links, sincronizar e gerenciar links de BM', reason: 'escopo', note: 'Coleta e aceite automático de links de convite (inclusive com senha ou e-mail temporário) não são feitos. Convites legítimos por e-mail estão em “Convidar pessoas”.' },
    { title: 'Backup de BM por e-mail temporário', reason: 'escopo', note: 'Manter acesso oculto com caixas temporárias não é feito. Para ter um administrador reserva, convide uma pessoa real.' },
    { title: 'Checar BM “die selfie” e contestações', reason: 'escopo', note: 'Sondar fluxos internos de contestação e verificação não é feito. Contestações são feitas pelo próprio usuário na Meta.' },
    { title: 'Trocar e-mail do usuário do BM', reason: 'escopo', note: 'Depende de caixa temporária e captura de código. O e-mail se altera nas configurações do BM.' },
    { title: 'Adicionar Instagram ao BM por cookies', reason: 'escopo', note: 'Login por cookies não é feito. Vincule o Instagram pela Página ou pelo Gerenciador.' },
    { title: 'Criar conta WABA “read-only” preenchendo dados falsos do BM', reason: 'escopo', note: 'Sobrescrever dados legais do BM com dados aleatórios não é feito.' },
    { title: 'Criar BM em lote ou burlar limites de BM/contas', reason: 'escopo', note: 'Modos de burlar limite não são feitos. Criar BM principal não tem endpoint; BM filho (owned_businesses) é restrito a parceiros aprovados pela Meta.' },
    { title: 'Excluir BM permanentemente', reason: 'api', note: 'Não há endpoint para excluir um Business Manager.' },
    { title: 'Criar Página dentro do BM', reason: 'api', note: 'A criação de Páginas pela Graph API não está disponível para apps em geral.' },
    { title: 'Reativar Página desativada', reason: 'api', note: 'Reativação é um fluxo de contestação na interface da Meta.' },
    { title: 'Criar aplicativo no BM', reason: 'api', note: 'Apps são criados no painel de desenvolvedores; a Business Management API não expõe isso.' },
    { title: 'Exibir ou separar contas “read-only”', reason: 'api', note: 'Visibilidade e fechamento de contas não têm endpoint oficial.' },
    { title: 'Renomear o usuário (nome do perfil)', reason: 'api', note: 'O nome da pessoa vem do perfil dela; só o nome do BM muda pela API.' },
    { title: 'Revogar tokens de usuários do sistema', reason: 'api', note: 'A API permite gerar tokens, mas não oferece revogação em lote; revogue nas configurações do BM.' },
    { title: 'Alterar dados legais, endereço e dados fiscais do BM', reason: 'api', note: 'A atualização do BM pela API cobre nome e poucos campos; dados ligados à verificação do negócio se editam na Central de Segurança.' },
    { title: 'Desvincular conta do Instagram do BM', reason: 'api', note: 'Sem endpoint confirmado na v26.0; remova pelo Gerenciador.' },
    { title: 'Sair do BM pelo modo “BM isca”', reason: 'escopo', note: 'Remover pessoas de outro BM por meio de um BM intermediário não é feito. “Sair do BM” remove só o seu acesso.' },
  ],
}
export { VERIF, roleLabel }
