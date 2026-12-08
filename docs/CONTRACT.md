# AdsPilot — contrato interno

App React (Vite, React 19, JavaScript puro, sem TypeScript, sem biblioteca de UI). Interface em português do Brasil.
Tudo usa **apenas a API oficial da Meta** (Graph / Marketing API `v26.0`) através de `src/api/client.js`.
Especificações funcionais: `docs/specs/*.md` (leia a do seu módulo e `grade.md`).

## Regras para todos

- Código escrito do zero. Nada de nome, texto, logo ou código do eztool. Rótulos em português, com nomes próprios.
- Fora do escopo, não implementar: contas clone/perfis falsos, guardar senha/cookie/2FA do Facebook, cartões (adicionar, trocar, rodízio), burlar restrição/verificação/limites, raspar UIDs de pessoas, curtir/comentar/seguir/entrar em grupos em massa, links de convite de BM em massa, endpoints internos do Facebook (só `graph.facebook.com`).
- O que a spec marca "não disponível na API oficial" ou "fora do escopo" NÃO vira utilitário: entra na lista `unavailable` do recurso (ver abaixo), para a tela de Cobertura.
- Endpoint marcado "verificar" na spec: implemente pelo que a documentação oficial da Meta diz (pode consultar developers.facebook.com com WebFetch/WebSearch) e deixe um comentário `// verificar em conta real` quando não der para confirmar.
- Cada agente mexe **só nos seus arquivos** (lista na sua tarefa). Não edite `src/App.jsx`, `src/styles.css`, `src/api/*`, `src/core/runner.js`, `src/core/listInput.js`, `src/core/scope.js`, `src/mock/server.js`, `src/mock/seed-base.js`, `src/mock/handlers/base.js`, `package.json`. Se precisar de algo neles, diga no relatório final.
- Não rode `git commit`, `git add`, `npm install`. Não rode `vite build` (outros agentes estão escrevendo ao mesmo tempo e o build de todos quebra junto): valide com `npx vitest run tests/unit/<seu arquivo>`.
- Valores monetários da Meta vêm na menor unidade (centavos) como string. IDs são sempre string (nunca `Number`).
- Sem `alert/confirm/prompt`. Sem dependências novas.

## Cliente da API (`src/api/client.js`)

```js
api.get(path, params, { token, signal })      // objeto
api.post(path, params, opts)                  // objetos em params são serializados em JSON
api.del(path, params, opts)
api.list(path, params, { max, token, signal })// array, segue paginação
api.demo                                       // true no modo demonstração
```
Erros: `ApiError` com `message`, `code`, `subcode`, `transient` (vale nova tentativa). Chamadas de Página usam o token da Página: `{ token: row.access_token }`.

## Modo demonstração (`src/mock/`)

`api.*` em modo demo cai em `mockGraph(method, path, params)`. O caminho `/{id}/{aresta}` é resolvido pelo **tipo do nó** `id` no banco em memória.
Cada módulo traz **um** arquivo `src/mock/handlers/<módulo>.js` (carregado sozinho por `import.meta.glob`):

```js
export function extend(db) { /* dados extras: db.add('tipo', {...}), ou enriquecer db.get('act_1001') */ }
export function register(on, GraphError) {
  on('adaccount', 'GET', 'assigned_users', ({ db, node, params }) => ({ data: [...] }))
  on('adaccount', 'POST', 'assigned_users', ({ db, node, params }) => { ...; return { success: true } })
}
```
- `db.get(id)`, `db.must(id, tipo)`, `db.all(tipo, pred)`, `db.add(tipo, obj)`, `db.remove(id)`, `db.nextId(prefixo)`, `db.meId`.
- Sem rota registrada: `GET /{id}` devolve o nó, `POST /{id}` faz `Object.assign(nó, params)`, `DELETE /{id}` remove. Aresta sem rota dá erro.
- Tipos e ids já semeados (`src/mock/seed-base.js`): `user` (me), `business` bm_1..bm_3, `business_user` (`bm_1_u1`...), `adaccount` act_1001..act_1005, `campaign` c_1..c_7, `adset` as_1..as_5, `ad` ad_1..ad_5, `pixel` px_1/px_3/px_4, `page` pg_1..pg_3, `post`, `comment`, `conversation`, `message`. Rotas básicas em `handlers/base.js` (leia antes de registrar: não registre de novo uma rota que já existe ali, a última carga venceria).
- O mock deve validar como a API real (parâmetro obrigatório ausente → `throw new GraphError('(#100) ...', 100)`; sem permissão → código 200) e **mudar o banco**, para que recarregar mostre o efeito.
- Dados fictícios plausíveis em português, domínios `.example`. Nunca dados reais.

## Recurso (`src/resources/<id>/index.js`, `export default`)

```js
export default {
  id: 'ads',                       // também é a rota #/ads e a chave de persistência
  title: 'Contas de anúncio', subtitle: '...',
  nav: { group: 'Anúncios', label: 'Contas de anúncio', icon: '▤', order: 10 },
  rowId: (row) => row.id,
  load: async (api, { signal } = {}) => rows,          // carga completa dos ativos
  reloadGroups: [{ id: 'saldo', title: 'Saldo e limites' }],                 // opcional
  reloadInfo: async (api, row, groupIds, { signal }) => patch,               // opcional: recarrega colunas de UMA linha
  columns: [ColumnDef], filters: [FilterDef], copyOptions: [CopyOption],
  utilities: [UtilityDef],
  unavailable: [{ title, reason: 'api' | 'escopo', note }],                  // o que ficou de fora e por quê
}
```

### ColumnDef
```js
{ id: 'spend_cap', title: 'Limite de gasto', group: 'Financeiro',   // group é opcional (agrupa no painel de colunas)
  type: 'text' | 'id' | 'number' | 'money' | 'date' | 'status' | 'list' | 'bool',
  value: (row) => bruto,              // usado para ordenar, filtrar, copiar e exportar. 'list' devolve array de {id,name} ou de strings
  currency: (row) => 'BRL',           // só para money (value em centavos)
  render: (row) => ReactNode,         // opcional; padrão por tipo
  tone: (row) => 'ok'|'warn'|'bad'|'mute',   // só para status; value devolve o rótulo
  width: 160, pinned: false, hidden: false,  // estado inicial
  filter: 'text' | 'select' | 'number' | 'date' | false,   // padrão pelo tipo; 'select' usa os valores distintos
}
```
A grade acrescenta sozinha: checkbox, Nº e a coluna Progresso. Não as declare.

### FilterDef (filtros gerais da barra)
`{ id, title, options: [{ value, label }], test: (row, value) => bool }`

### CopyOption (menu de contexto → Copiar)
`{ id, title, get: (row) => string | string[] | null }` — "Copiar ID" já existe. Listas saem como `ID | Nome`, um por linha.

### UtilityDef
```js
{ id: 'renomear', title: 'Renomear contas', description: 'uma frase', group: 'Dados da conta', danger: false,
  guide: 'texto curto em markdown simples: o que faz, o que precisa, o que confere depois',
  fields: [FieldDef],
  validate: (cfg) => ({ campo: 'mensagem' }),          // opcional, além da validação padrão
  prepare: async ({ api, signal }, rows, cfg) => shared, // opcional, uma vez por execução
  run: async (ctx, row, cfg, shared) => ({ message: 'o que aconteceu nesta linha', patch: { ...colunas alteradas } }),
}
```
`ctx`: `api`, `signal`, `index`, `total`, `log(msg, passo)`, `skip(msg)` (pula a linha sem erro), `pick(fieldId)` (valor da lista distribuído para esta linha, ou `undefined`), `patch(obj)`.
- Falha = `throw` (o `ApiError` já sobe sozinho). Erro definitivo de validação: `throw Object.assign(new Error('...'), { transient: false })`.
- `message` é o que aparece na coluna Progresso: curto e específico ("3 pessoas removidas", "Limite: R$ 500,00").
- Devolva `patch` com os campos da linha que mudaram, para a grade refletir sem recarregar.
- `danger: true` para remoções e mudanças difíceis de desfazer (a interface pede confirmação).

### FieldDef
```js
{ id, label, help, required, default, showIf: (cfg) => bool,
  type: 'text' | 'textarea' | 'number' | 'money' | 'select' | 'checkbox' | 'list' | 'scope',
  options: [{ value, label }],        // select
  min, max, placeholder,
  listHelp: 'formato de cada linha',  // list
  scopeLabel: 'pessoas' }             // scope: o que está sendo escolhido dentro de cada ativo
```
- `list` → `cfg[id] = { text, order: 'seq'|'random', onEnd: 'skip'|'loop' }`; use `ctx.pick(id)`.
- `scope` → `cfg[id] = { mode: 'all'|'id'|'name', text, except }`; use `matchScope(cfg[id], itens, { id, name })` de `src/core/scope.js`.
- `money` → o usuário digita em unidade (ex.: 500,00); `cfg[id]` chega como número em unidade. Converta para centavos no `run`.

## Testes

`tests/unit/<módulo>.test.js` com vitest, usando `tests/harness.js`:
```js
import { setup, runUtility } from '../harness.js'
import resource from '../../src/resources/ads/index.js'
const { db, api } = setup()                     // zera o banco de mentira
const r = await runUtility(resource, 'renomear', ['act_1001'], { nomes: { text: 'Novo nome' } }, { api })
expect(r.state('act_1001').status).toBe('FINISHED'); expect(db.get('act_1001').name).toBe('Novo nome')
```
Cubra: `load` devolve linhas com todas as colunas calculáveis (`value` de cada coluna não lança), cada utilitário no caminho feliz **e** em um caminho de erro, e o efeito no banco.

### Testes de tela (opcionais, mas desejados)
`tests/e2e/<módulo>.steps.mjs` (puppeteer, servidor de desenvolvimento em `http://localhost:5179/`, já ligado; não suba outro):
```js
export default async function ({ page, step, go, expect, clickText, type, sleep, gridRows, selCount, toastText, waitRun }) {
  await step('BM: grade carrega', async () => { await go('bm'); await expect('Agência Norte'); if ((await gridRows()) !== 3) throw new Error('linhas') })
}
```
Rode só os seus: `E2E_ONLY=<módulo> node tests/e2e.mjs`. Veja exemplos de uso da grade/painel nos passos "Contas: …" de `tests/e2e.mjs` (não edite esse arquivo). Como outros agentes escrevem ao mesmo tempo, o app pode quebrar por um arquivo alheio pela metade: se o erro apontar para arquivo que não é seu, espere um minuto e tente de novo; nunca conserte arquivo alheio. Captura de tela: `node tests/tools/shot.mjs <rota> /tmp/shots/<nome>.png [largura] [altura] [light|dark]` e abra a imagem com Read.

## Grade (`src/core/DataGrid.jsx`) — props
```jsx
<DataGrid storageKey="ads" columns rows rowId
  selection={Set} onSelectionChange={(Set) => {}}
  progress={Map /* rowId -> { status, message, hadError, log } */} onOpenLog={(rowId) => {}}
  filters copyOptions exportName="contas-de-anuncio"
  onDeleteRows={(ids) => {}}  loading error emptyText
  toolbarStart={node} toolbarEnd={node} banner={node} />
```
A grade é dona de: busca, filtros gerais e por coluna, limpar filtros, ordenação, colunas (fixar/ocultar/reordenar/largura, persistido por `storageKey`), seleção por checkbox e por intervalo de células, menu de contexto, cópia, exportação (CSV e Excel), coluna Progresso, rodapé com Total / Selecionadas / Intervalo, paginação.

## Tela de gerenciamento (`src/core/ManagerScreen.jsx`)
`<ManagerScreen resource={def} />` junta: carga/recarga de dados (faixa "atualizado em"), a grade, o painel lateral de utilitários (`UtilityPanel.jsx`), Iniciar/Parar, log por linha, resumo ao fim.

## Recursos em abas
`index.js` pode exportar um **array** de recursos. Recursos com o mesmo `tabGroup` aparecem como abas na mesma tela (`tabLabel` é o texto da aba); só o primeiro precisa de `nav`. Ex.: Campanhas / Conjuntos / Anúncios.
