# AdsPilot — especificação funcional: contas de anúncio e campanhas

Fonte: documentação pública do eztool.vn (índice em `/docs`, telas `manager-ads` e `manager-camp`, e os 23 utilitários da seção "Tiện ích Ads"), lida em 2026-12-08. Tudo abaixo está descrito com palavras próprias; nada foi copiado literalmente. Onde a página não informa, está escrito **não documentado**.

Legenda da coluna "API oficial":

- **viável** — existe endpoint/campo documentado na Graph/Marketing API.
- **verificar** — acredito que exista, mas não confirmei na referência pública (ou a referência diverge do SDK). Testar contra a versão em uso (v26.0) antes de construir.
- **não disponível na API oficial** — o eztool faz isso com a sessão do navegador e endpoints internos do Facebook; não há equivalente público.
- **fora do escopo** — recomendo não construir (ver justificativa na linha).

Abreviações do original: TKQC = conta de anúncio; BM = Business Manager; "dòng 1" = BM dono da conta; "dòng 2" = BM com acesso compartilhado (parceiro/agência) — esta leitura de "dòng 2" é interpretação minha a partir do contexto; a documentação não define o termo.

O que verifiquei na referência da Meta nesta sessão (developers.facebook.com): campos de leitura e parâmetros de atualização do nó Ad Account; edges `assigned_users` (GET/POST/DELETE), `agencies` (GET/DELETE apenas) e `DELETE /{business_id}/ad_accounts`. As páginas de `client_ad_accounts` e `business_invoices` não abriram — o que digo sobre elas vem de memória e está marcado **verificar**.

---

## 1. Grades

### 1.1 Grade de contas de anúncio ("Quản lý tài khoản ADS")

A página documenta 30 colunas (a descrição original de várias delas é genérica; mantive o que está escrito e marquei a dúvida).

| # | Coluna (original) | Nome em português | O que mostra (segundo a página) | Campo na API oficial |
|---|---|---|---|---|
| 1 | Trạng thái | Status | Situação da conta no último carregamento | `account_status` (1 ativa, 2 desativada, 3 com pendência, 101 fechada etc.) |
| 2 | Tài khoản | Conta | Nome de exibição da conta | `name` |
| 3 | ID TKQC | ID da conta | Identificador; o prefixo `act_` é só representação | `account_id` / `id` |
| 4 | Ghi chú | Nota | Campo de anotação da conta nos dados carregados | Não é campo da Meta — guardar localmente no AdsPilot |
| 5 | Số dư | Saldo | Saldo de cobrança devolvido pelo Facebook, conforme tipo de conta e moeda | `balance` |
| 6 | Ngưỡng | Limite de faturamento | Limiar de cobrança atual (contas que pagam por limiar) | verificar — edge `adspaymentcycle` (`threshold_amount`); não aparece na tabela de edges da referência |
| 7 | Ngưỡng còn lại | Limiar restante | Quanto falta para atingir o limiar | Calculado: limiar − `balance` (depende do item 6) |
| 8 | Limit | Limite | A página descreve como "quantidade máxima de anúncios registrada". No uso comum desse tipo de ferramenta, "limit" é o limite diário de gasto — a página não confirma | verificar — se for limite de anúncios: `GET /act_{id}/ads_volume`; se for limite diário de gasto: `adtrust_dsl` (o campo responde na Graph API, mas **não consta** na lista de campos da referência) |
| 9 | Limit ẩn | Limite oculto | Limite adicional quando a fonte fornece; vazio se indisponível | não disponível na API oficial |
| 10 | Quỹ hiện có | Fundos disponíveis | Total de fundos pré-pagos ainda utilizáveis | verificar — `is_prepay_account` + `funding_source_details`; saldo pré-pago exato pode não estar exposto |
| 11 | Giới hạn chi tiêu | Limite de gasto da conta | Teto total de gasto configurado | `spend_cap` |
| 12 | Giới hạn còn lại | Limite restante | Quanto ainda pode ser gasto até o teto | Calculado: `spend_cap` − `amount_spent` |
| 13 | Tổng tiêu | Total gasto | Gasto acumulado (não é o gasto do dia) | `amount_spent` |
| 14 | Tiền tệ | Moeda | Moeda da conta | `currency` |
| 15 | Quảng cáo | Anúncios | Número de anúncios registrados | `GET /act_{id}/ads?summary=total_count&limit=0` |
| 16 | SL Admin | Qtde. de admins | Número de administradores | `GET /act_{id}/assigned_users?business={bm_id}` (`summary.total_count`); só para contas em BM |
| 17 | Admin ẩn | Admins ocultos | Número de administradores ocultos | não disponível na API oficial |
| 18 | Vai trò | Papel | Papel ou relação de posse do usuário logado com a conta | `user_tasks` |
| 19 | Thanh toán | Pagamento | Situação ou tipo do meio de pagamento | `funding_source_details` (exige permissão de gestão) |
| 20 | Ngày lập hóa đơn | Data da próxima fatura | Próxima data de cobrança, se o Facebook informar | verificar — `next_bill_date` não consta na referência |
| 21 | Số ngày đến hạn TT | Dias até a cobrança | Estimativa de dias até a próxima fatura | Calculado a partir do item 20 |
| 22 | Quốc gia | País | A página diz só "países registrados" | `business_country_code` |
| 23 | Lý do khóa | Motivo do bloqueio | Motivo de restrição/desativação devolvido pela fonte | `disable_reason` (código numérico; não traz o texto detalhado da tela de Qualidade da Conta) |
| 24 | Ngày tạo | Data de criação | Data/hora de criação | `created_time` |
| 25 | Loại | Tipo | A página diz só "tipos registrados" (provável: pessoal × empresa — não confirmado) | `is_personal`, `business` |
| 26 | ID Gốc | ID de origem | ID do dono original da conta | `owner` |
| 27 | BM | BM | BM que possui ou gerencia a conta | `business{id,name}` |
| 28 | BM (Dòng 2) | BM (linha 2) | Informação adicional de BM na segunda linha da célula | `GET /act_{id}/agencies` |
| 29 | Múi giờ | Fuso horário | Fuso da conta | `timezone_name`, `timezone_offset_hours_utc` |
| 30 | Tiến trình | Progresso | Estado e mensagem da última execução naquela linha | Local (estado do AdsPilot) |

Chamada-base sugerida: `GET /me/adaccounts?fields=account_id,name,account_status,disable_reason,balance,amount_spent,spend_cap,currency,created_time,timezone_name,business{id,name},owner,is_personal,is_prepay_account,funding_source_details,user_tasks,business_country_code` (permissão `ads_read`; `funding_source_details` pede `ads_management`).

Comportamento da tela que a página documenta:

- Grupos de informação carregáveis separadamente: identificação/status; financeiro; pagamento; permissões e relações; progresso. Um grupo só aparece se foi selecionado no carregamento e se o usuário tem permissão.
- Célula vazia não significa zero. Não somar nem comparar linhas de moedas diferentes.
- Os valores não são editáveis direto na grade; alterações passam pelos utilitários.
- Fluxo de execução: filtrar → selecionar linhas (não apenas células) → abrir utilitário na barra lateral → conferir o alcance → "Iniciar" → acompanhar a coluna Progresso e o resumo final (sucesso / falha / ignorado).
- Barra de ferramentas, filtros específicos e menu de contexto desta tela: **não documentado** (há guias genéricos de busca, ordenação, fixar/ocultar colunas, copiar e exportar).

Comportamentos gerais das grades (guias auxiliares):

- Dados salvos × dados novos: a grade abre com o último carregamento; "atualizar dados" busca de novo. Recarregar ativos (quando faltam linhas) é diferente de recarregar informações (quando faltam colunas). Filtro e busca só estreitam o que já foi carregado.
- Escopo de alvo nos utilitários que oferecem: **Todos**, **Por ID** (um por linha; aceita `ID | Nome`, usando só o ID) e **Por nome** (trecho, sem diferenciar maiúsculas). Alguns têm lista de **ignorar** aplicada depois.
- Listas multilinha: distribuição **Sequencial** ou **Aleatória**; quando a lista acaba, **Voltar ao início** ou **Ignorar**.
- Estados de processamento por linha: QUEUED, RUNNING, RETRY, SUCCESS, FINISHED, ERROR, TIMEOUT, STOPPED. Ao fim, um resumo com contagem por estado.
- Configuração de execução: atraso (ms) entre utilitários/tentativas, número de novas tentativas, tempo máximo por linha (ms), "parar tudo ao primeiro erro", e uma chave para manter os padrões. Valores padrão: **não documentado**. Um utilitário ligado com configuração inválida bloqueia a execução inteira.

### 1.2 Grade de campanhas / conjuntos / anúncios ("Quản lý Camp")

A página **não lista as colunas individualmente**. O que ela documenta:

**Três níveis (abas):**

| Aba (original) | Nome em português | O que é |
|---|---|---|
| Chiến dịch | Campanha | Nível superior; contém conjuntos |
| Nhóm QC | Conjunto de anúncios | Guarda configurações de entrega e os anúncios; cada linha aponta para a campanha-mãe |
| Quảng cáo | Anúncio | Conteúdo veiculado; cada linha aponta para o conjunto e a campanha |

As colunas mudam conforme o nível; ao trocar de aba só aparecem as que o nível suporta.

**Grupos de colunas (nomes exatos das colunas: não documentado):**

| Grupo | Conteúdo indicado pela página | Campos na API oficial (sugestão minha para preencher o grupo) |
|---|---|---|
| Identificação e status | — | `id`, `name`, `status`, `effective_status`, `objective`; no anúncio `adset_id`, `campaign_id`, `creative{id,thumbnail_url}` |
| Orçamento e agenda | — | `daily_budget`, `lifetime_budget`, `budget_remaining`, `bid_strategy`, `start_time`, `stop_time` (campanha) / `end_time` (conjunto) |
| Desempenho e entrega | Resultados, custo por resultado, alcance, impressões, frequência, CPM | Insights: `spend`, `impressions`, `reach`, `frequency`, `cpm`, `actions`, `cost_per_action_type`; `results`/`cost_per_result` — verificar disponibilidade na versão |
| Cliques | CPC, CTR | `clicks`, `inline_link_clicks`, `cpc`, `ctr`, `inline_link_click_ctr` |
| Engajamento | — | `actions` (tipos `post_engagement`, `post_reaction`, `comment`, `post`) |
| Vídeo | — | `video_play_actions`, `video_p25_watched_actions` … `video_p100_watched_actions`, `video_thruplay_watched_actions` |
| Mensagens | — | `actions` com `onsite_conversion.messaging_conversation_started_7d` |
| Conversões e vendas | — | `actions`/`action_values` por tipo (ex.: `purchase`), `purchase_roas` (ROAS não é citado na página) |

**Métricas que a página explica:** Resultados (dependem do objetivo e da atribuição); Custo por resultado (média); Alcance (pessoas únicas); Impressões (exibições totais); Frequência (impressões ÷ alcance); CPM, CPC e CTR (denominadores diferentes, não se substituem); métricas de conversão só fazem sentido se o tipo de resultado e o rastreamento batem com a campanha.

**Fluxo de carga:** escolher as contas → escolher o mesmo período para as linhas a comparar → abrir o nível → escolher um conjunto de colunas pronto ou ligar colunas à mão → atualizar depois de mudar fonte, período ou colunas. Comparação só vale com período, fuso e atribuição iguais. Vazio ≠ zero.

**Não documentado:** lista de colunas, nomes dos conjuntos de colunas prontos, opções de período, filtros, ações em massa (ligar/pausar, editar orçamento), botões da barra.

Chamadas-base sugeridas: `GET /act_{id}/campaigns`, `/adsets`, `/ads` com os campos acima; métricas por `GET /act_{id}/insights?level=campaign|adset|ad&time_range={...}` (ou `date_preset`), com `action_attribution_windows` fixo para manter comparabilidade. Ligar/pausar e orçamento, se o AdsPilot quiser oferecer: `POST /{id}` com `status` / `daily_budget`.

---

## 2 e 3. Utilitários de Ads (23) com mapeamento para a API oficial

Todos operam sobre as contas selecionadas na grade e registram o resultado por conta na coluna Progresso/log.

| # | Nome original | Nome em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|---|
| 1 | Add thẻ | Adicionar cartão | Associa cartões de uma lista às contas selecionadas, um por conta | Lista, um cartão por linha: número, mês, ano, CVV e nome opcional separados por barra vertical; valida tamanho, Luhn, validade e CVV antes de começar; nome padrão do titular; código de país opcional (2 letras) que substitui o país de cobrança da conta; distribuição sequencial ou aleatória; ao esgotar: voltar ao início ou ignorar | Sucesso mostra os 4 últimos dígitos; repassa a mensagem de erro do Facebook; se houver verificação (3DS), o usuário conclui no Facebook; linha inválida na lista cancela a execução inteira indicando o número da linha | **fora do escopo** — julgamento meu: (a) não há endpoint público para cadastrar meio de pagamento; (b) exigiria o app receber e guardar número completo e CVV (PCI DSS); (c) o rodízio de listas de cartões entre contas é o padrão usado para contornar controles de cobrança. A página diz para usar só cartões autorizados; ela não fala em cartões de terceiros. Alternativa: exibir `funding_source_details` (leitura) e link para a tela de cobrança da Meta |
| 2 | Cấp quyền vào TKQC | Conceder acesso à conta | Dá ao usuário do BM (o próprio usuário logado dentro de cada BM) as permissões de análise, anúncio, rascunho e gestão nas contas selecionadas | Método: "Metasuite" (padrão) ou "Graph", sem troca automática em caso de falha; lista multilinha `usuárioDoBM\|IDdoBM`; botão que preenche a lista lendo as colunas BM e BM (linha 2) das contas marcadas, sem duplicar BMs | Sucesso se todos os usuários correspondentes foram concedidos; falha com os motivos agrupados entre colchetes; um usuário com erro não interrompe os demais; o usuário só é aplicado a contas do BM correspondente | **viável** — `POST /act_{id}/assigned_users` com `user` (ID de usuário do BM ou de sistema) e `tasks=[MANAGE,ADVERTISE,ANALYZE,DRAFT]`. Lista de usuários: `GET /{bm_id}/business_users` ou `GET /me/business_users`. Permissão `business_management` + `ads_management` |
| 3 | Check die tự động hoá | Verificar restrição por automação | Identifica contas restritas por motivo de automação que ainda não foram contestadas | Sem opções; caixa de resultado que acumula IDs (pode conter IDs de execuções anteriores); botões "filtrar pelo resultado" e "remover filtro"; exige interface do Facebook em vietnamita ou inglês, porque reconhece o motivo pelo texto | IDs que batem entram na caixa; contas já contestadas ou indeterminadas ficam só com o estado no Progresso; erros pedem conferir acesso e rodar de novo | **não disponível na API oficial** — motivo detalhado e situação de contestação não são expostos. Substituto parcial viável: `GET /act_{id}?fields=account_status,disable_reason` e filtrar a grade por esses códigos |
| 4 | Check TK Die Selfie | Verificar contestação por selfie | Verifica se a conta desativada consegue abrir a tela de contestação por vídeo-selfie e guarda ID + link de contestação | Sem opções; caixa de resultado no formato `ID\|link`; filtro pelo resultado; contas desativadas em definitivo são puladas antes | Marca o status na grade só para contas confirmadas na execução; erro de leitura não significa inelegível; a verificação pode criar ou recuperar um registro de contestação no Facebook; não grava nem envia vídeo | **não disponível na API oficial** — fluxo de contestação é só pela interface. Cautela: dispara contestações em massa; não recomendo reproduzir. Alternativa: link por conta para a página de Qualidade da Conta |
| 5 | Check xác minh vị trí | Verificar exigência de localização | Identifica contas que precisam verificar a localização da empresa | Sem opções; caixa de resultado com IDs; filtrar / remover filtro | IDs exigidos entram na caixa; erros no Progresso (conferir acesso e repetir) | **não disponível na API oficial** — exigência não exposta em campo público (verificar se `failed_delivery_checks` ou `capabilities` trazem algum indício) |
| 6 | Chỉ định đối tác | Designar parceiro | Compartilha a conta com um ou mais BMs parceiros | Modo "por ID" (padrão): lista de IDs de BM, um por linha, aceita prefixo `bm_`, remove duplicados. Modo "por link": quantidade de links por conta (padrão 1, mínimo 1), sem IDs; saída acumulada `ID da conta\|link`. Papel: administrador (anunciar, analisar, rascunho, gerir), anunciante (sem gerir) ou analista (só analisar). Atraso entre parceiros na mesma conta: padrão 2 s, 0 permitido | Modo ID: contagem de BMs com sucesso e com falha no log da conta. Modo link: falha ao criar/salvar interrompe os links restantes daquela conta, sem nova tentativa; links confirmados são mantidos. Exige que a conta tenha BM dono identificável | **viável (modo ID) — verificar**: `POST /act_{id}/agencies` com `business` e `permitted_tasks` (o SDK oficial expõe essa chamada, mas a referência pública lista só GET e DELETE nesse edge). Caminho alternativo: o BM parceiro pede acesso com `POST /{bm_parceiro}/client_ad_accounts` (`adaccount_id`, `permitted_tasks`) — verificar. **Modo link: não disponível na API oficial** |
| 7 | Đóng mở tài khoản | Fechar / reabrir conta | Fecha ou reabre as contas selecionadas; não recupera contas desativadas pelo Facebook | Ação: abrir ou fechar. Só ao fechar: método "API Business" ou "Adsmanager" (diferença não documentada) e uma chave, desligada por padrão, que procura novas contas depois de um fechamento bem-sucedido | Fechamento atualiza o status na grade; com a chave ligada informa se achou conta nova e o ID (não a adiciona à grade); saldo devedor ou problema de pagamento pode fazer o Facebook recusar | **não disponível na API oficial** — a referência do nó Ad Account não tem operação de fechar/reabrir (verificar). A chave "procurar novas contas" serve para obter conta nova após fechar a antiga: **fora do escopo** |
| 8 | Đổi tên tài khoản | Renomear conta | Renomeia contas a partir de uma lista de nomes, com sufixo opcional | Lista de nomes + modo de distribuição; sufixo: nenhum, aleatório (6 dígitos), data e hora da execução, ou sequencial com número inicial (inteiro, padrão 1) | Mostra o nome final; conta cujo nome novo é igual ao atual é pulada; não altera campanhas, orçamento nem pagamento | **viável** — `POST /act_{id}` com `name` |
| 9 | Đổi thông tin | Alterar dados da conta | Atualiza país, moeda, fuso, razão social, identificação fiscal e endereço | Método: "Metasuite" (padrão). País, moeda e fuso com opção "não alterar"; razão social; número fiscal; endereço 1 e 2; cidade; estado (exatamente 2 caracteres, convertido para maiúsculas); CEP. Campo vazio não é alterado. O endereço vai como grupo: mudar uma parte exige preencher país, endereço 1, cidade, estado e CEP | Log por conta e por campo: aceito, ignorado ou recusado; sem nenhum campo configurado a linha é marcada como ignorada e nada é enviado; o Facebook costuma recusar moeda/fuso em conta ativa | **viável em parte** — `POST /act_{id}` com `business_info` (nome, endereço, cidade, estado, CEP, país; chaves internas a verificar). **Moeda, fuso e número fiscal não constam** nos parâmetros de atualização da referência (só na criação da conta): tratar como não disponível / verificar |
| 10 | Giới hạn chi tiêu | Limite de gasto da conta | Define, remove o teto de gasto da conta ou zera o valor já gasto | Ação: alterar limite (exige valor na moeda da conta), zerar o gasto acumulado (não remove o limite) ou remover o limite | Não documentado em detalhe; o Facebook pode recusar valor inválido para a conta/moeda | **viável** — `POST /act_{id}` com `spend_cap={valor}`; `spend_cap_action=reset` para zerar o gasto; `spend_cap_action=delete` (ou `spend_cap=0`) para remover. Verificar valores aceitos de `spend_cap_action` e a unidade (escrita em unidade da moeda × leitura em centavos) |
| 11 | Kích hoạt trả trước | Ativar pré-pago | Converte as contas selecionadas para o modo pré-pago | Sem opções | Não documentado; avisos: o Facebook pode não suportar a conversão em algumas contas, anúncios param se o saldo acabar, não usar como alternância temporária | **não disponível na API oficial**. Leitura possível: `is_prepay_account`, `funding_source_details` |
| 12 | Lên Camp | Subir campanha | Cria campanha de engajamento, impulsiona publicação ou trabalha com rascunhos, conta por conta, de forma independente | **Modo engajamento / impulsionar:** orçamento em USD (obrigatório, > 0, convertido para a moeda de cada conta); Página e Publicação (obrigatórias); nível do orçamento — conjunto ou campanha (só engajamento); ID de pixel opcional (só engajamento); título do impulsionamento (só impulsionar); local por país (padrão VN) ou por coordenada (latitude, longitude, raio inteiro ≥ 1 km, país); gênero (todos, masculino, feminino); idade de 13 a 65; nomes de campanha/conjunto/anúncio com um valor padrão quando vazios. **Modo rascunho:** origem colada/lida de uma conta-modelo (exatamente uma conta com rascunho completo) ou arquivo (Excel — só a primeira aba —, CSV, TXT); tarefas encadeadas: importar rascunho → duplicar (quantidade separada por nível; 0 pula) → apagar rascunhos de origem (só com duplicar ligado) → publicar (atraso 0 = tudo de uma vez; 1–100 s = publica campanha e conjunto, espera, reconfere a cada 5 s por até 20 s e só então publica os anúncios) | Erro em uma conta não descarta as demais; etapa com falha impede as seguintes; mensagens para: conta-modelo não única, rascunho incompleto, falha ao duplicar (pula a publicação), falha ao publicar com o nível entre colchetes, sessão inválida, falha de arquivo. Rótulo próprio de sucesso: não documentado. Cada objeto é enviado uma única vez | **viável (engajamento / impulsionar)** — `POST /act_{id}/campaigns` (`objective=OUTCOME_ENGAGEMENT`, `special_ad_categories`, orçamento aqui se for no nível da campanha) → `POST /act_{id}/adsets` (`targeting` com `geo_locations.countries` ou `custom_locations`, `age_min`, `age_max`, `genders`, `optimization_goal`, `billing_event`, `promoted_object`) → `POST /act_{id}/adcreatives` (`object_story_id={page_id}_{post_id}`) → `POST /act_{id}/ads`. Páginas: `GET /me/accounts` ou `GET /act_{id}/promote_pages`; publicações: `GET /{page_id}/published_posts` (filtrar `is_eligible_for_promotion`); piso de orçamento: `GET /act_{id}/minimum_budgets`. Conversão USD → moeda da conta: sem taxa de câmbio oficial documentada — verificar. **Rascunhos do Gerenciador: não disponível na API oficial.** Substituto: criar com `status=PAUSED`, duplicar com `POST /{id}/copies` (campanha, conjunto, anúncio) e "publicar" mudando `status` para `ACTIVE` |
| 13 | Nhét vào dòng 2 BM | Adicionar conta à linha 2 de BMs | Coloca cada conta selecionada como conta compartilhada em todos os BMs de uma lista, sem transferir a posse | Método "Graph" ou "Metasuite" (sem troca automática); atraso entre BMs na mesma conta (padrão 2 s, 0 permitido); lista de IDs de BM, um por linha, duplicados processados uma vez | Log por conta com sucesso/falha por BM; erro em um BM não interrompe os outros; o Facebook pode recusar por limite ou situação da conta | **viável — verificar**: `POST /{bm_id}/client_ad_accounts` com `adaccount_id` e `permitted_tasks` (gera pedido de acesso; aprovação automática quando o mesmo usuário administra os dois lados — não confirmado) |
| 14 | Tách tài khoản | Separar conta | Em sequência: concede gestão da conta ao usuário logado, remove a conta do BM de origem e fecha a conta | Sem configuração própria; depende de a conta ter BM de origem válido (BM de linha 2 não serve) | Sucesso só com as três etapas; em falha indica a etapa e não executa as seguintes; etapas concluídas não são desfeitas; a grade não se atualiza sozinha | **não disponível na API oficial** como fluxo completo — etapa 1 viável (`POST /act_{id}/assigned_users`); etapa 2 `DELETE /{bm_id}/ad_accounts` com `adaccount_id` existe, mas a Meta restringe a remoção de contas pertencentes ao BM (verificar; erro 368 documentado); etapa 3 (fechar) sem endpoint. Cautela: o objetivo do fluxo não é explicado na página; não recomendo reproduzir |
| 15 | Tải hóa đơn | Baixar faturas | Baixa faturas e comprovantes de pagamento das contas selecionadas | Período: hoje, ontem, 7 dias, 30 dias, este mês, mês passado, todo o período (da criação da conta até hoje) ou personalizado; formato ZIP (documentos originais), PDF (padrão) ou CSV; pasta de destino com permissão de escrita concedida no navegador (precisa ser refeita após recarregar a página); chave "apenas notas fiscais" ligada por padrão | Sucesso mostra o nome do arquivo; nome repetido é renomeado, nunca sobrescreve; se o download automático falhar pode vir um link manual; em "todo o período" dá erro se a data de criação não puder ser lida | **não disponível na API oficial** para contas cobradas em cartão. Parcial: `GET /{bm_id}/business_invoices` só para BMs com faturamento mensal (verificar). Substituto: relatório de gasto por período gerado pelo AdsPilot via Insights (`spend` por dia), exportado em CSV/PDF — não é documento fiscal |
| 16 | Thêm người vào TKQC | Adicionar pessoa à conta | Adiciona usuários às contas pelo ID numérico | Lista de IDs, um por linha (só números; nome ou link não são aceitos) | Falha em um ID não interrompe os outros; papel concedido: não documentado | **viável em parte** — para usuários do BM: `POST /act_{id}/assigned_users` (`user`, `tasks`). Adicionar um perfil pessoal qualquer por ID a uma conta pessoal: o edge antigo `users` não consta na referência — verificar / provavelmente não disponível |
| 17 | Thoát tài khoản | Sair da conta | Remove o próprio usuário das contas selecionadas | Sem opções | Não documentado; avisos: deixar outro gestor antes de sair; depois disso a conta some para o usuário e só volta com novo convite | **viável — verificar**: `DELETE /act_{id}/assigned_users` com `user` = ID do próprio usuário no BM (confirmar se a auto-remoção é aceita) |
| 18 | Xác minh phone | Verificar telefone | Dispara a verificação de telefone em contas que exibem esse pedido, usando o número que o Facebook oferece | Sem opções; não permite informar outro número | Resultado por conta (textos não documentados); até 2 novas tentativas se vier vazio ou limitado; SMS, código e qualquer verificação extra são concluídos manualmente | **não disponível na API oficial** — verificação de segurança é feita pelo usuário na interface da Meta |
| 19 | Xóa admin | Remover administradores | Remove administradores comuns, administradores ocultos e/ou BMs de linha 2 das contas | Modo: remover todos; só ocultos; por ID (um por linha); por nome (trecho, sem diferenciar maiúsculas; não alcança ocultos, que não têm nome); só BMs de linha 2. Ignorar: não, por ID (usuário ou BM) ou por nome. Método: "Graph" (padrão) ou "Adsmanager", só para a remoção de admins. Atraso entre remoções na mesma conta: padrão 2 s. O próprio usuário logado é sempre preservado | Caixas de sucesso e falha no formato `conta \| usuário` ou `conta \| BM`, gravadas a cada remoção; se a checagem de ocultos falhar, registra o erro e segue com os comuns; remoção é imediata e irreversível | **viável em parte** — listar: `GET /act_{id}/assigned_users?business={bm_id}`; remover: `DELETE /act_{id}/assigned_users` com `user`; BMs de linha 2: `GET` e `DELETE /act_{id}/agencies` com `business`. **Administradores ocultos: não disponível na API oficial** |
| 20 | Xóa Camp, Nháp | Excluir campanhas e rascunhos | Apaga todas as campanhas, todos os rascunhos ou ambos nas contas selecionadas | Duas chaves independentes: apagar todas as campanhas; apagar todos os rascunhos | Mostra a quantidade apagada de cada tipo; mensagens de falha distintas para campanha e rascunho; exclusão não pode ser desfeita | **viável (campanhas)** — `GET /act_{id}/campaigns` e depois `DELETE /{campaign_id}` (ou `POST` com `status=DELETED`), agrupado em Batch API (até 50 por lote). **Rascunhos: não disponível na API oficial.** Recomendo confirmação explícita com a contagem antes de executar |
| 21 | Xóa đối tác | Remover parceiro | Remove BMs parceiros das contas | Escopo: todos os parceiros atuais ou por ID (um BM por linha) | Não documentado; a página manda conferir à parte os parceiros que não saíram; o parceiro removido perde visão e operação | **viável** — `GET /act_{id}/agencies` para listar; `DELETE /act_{id}/agencies` com `business={bm_id}` |
| 22 | Xoá khỏi dòng 2 BM | Remover da linha 2 de BMs | Tira cada conta dos BMs listados na coluna BM (linha 2) | Sem opções; exige carregar os dados antes para a coluna estar atual | Sem BM na coluna: conta ignorada com aviso; vários BMs: um por vez; sucesso remove o ID da coluna na hora; falha mantém o ID para repetir; erro em um BM não interrompe os outros | **viável — verificar**: `DELETE /act_{id}/agencies` com `business={bm_id}` (lado da conta) ou `DELETE /{bm_id}/ad_accounts` com `adaccount_id` (lado do BM) |
| 23 | Xóa thẻ | Remover cartão | Remove cartões das contas | Modo: todos os cartões devolvidos pelo Facebook, ou só os que terminam em determinados 4 dígitos (um por linha ou separados por vírgula; duplicados unidos; só exatamente 4 dígitos casam). Método "Graph" ou "Metasuite", sem troca automática | Resumo: cartões encontrados, removidos, com falha e ignorados; um erro não interrompe os demais; nenhum cartão casando termina como sucesso com total 0; o Facebook pode recusar cartão ainda vinculado; "todos" pode deixar a conta sem meio de pagamento | **não disponível na API oficial** — sem endpoint público de remoção de meio de pagamento. Leitura: `funding_source_details` |

### Contagem

| Categoria | Qtde. | Utilitários |
|---|---|---|
| Viável (total, parcial ou a verificar) | 13 | 2, 6, 8, 9, 10, 12, 13, 16, 17, 19, 20, 21, 22 |
| Não disponível na API oficial | 9 | 3, 4, 5, 7, 11, 14, 15, 18, 23 |
| Fora do escopo | 1 | 1 (mais a sub-opção "procurar novas contas" do 7) |

Viáveis sem ressalva: 2, 8, 10, 21. Os outros nove têm parte não disponível ou endpoint marcado "verificar".

---

## Notas para a implementação

1. **Permissões do token:** `ads_read` (grades), `ads_management` (alterações na conta, campanhas, dados de pagamento em leitura), `business_management` (usuários e BMs), `pages_read_engagement` / `pages_show_list` (listar páginas e publicações no utilitário 12).
2. **Itens a testar antes de construir** (marcados "verificar"): `adtrust_dsl`, `adspaymentcycle`, `next_bill_date`; `POST /act_{id}/agencies`; `POST /{bm}/client_ad_accounts`; chaves de `business_info`; valores de `spend_cap_action` e unidade de `spend_cap`; auto-remoção em `assigned_users`; `business_invoices`; `results` / `cost_per_result` em Insights.
3. **"Metasuite" / "Adsmanager" / "API Business"** são os caminhos internos do eztool (sessão do navegador). No AdsPilot só existe o caminho Graph; essa opção some da interface.
4. **Ações destrutivas** (19, 20, 21, 22, 17): a documentação original avisa que são imediatas e irreversíveis. Mostrar a contagem de itens afetados e pedir confirmação.
5. **Limites de taxa:** a Marketing API limita por conta de anúncio e por app (cabeçalhos `X-Business-Use-Case-Usage`, `X-Ad-Account-Usage`). Os atrasos configuráveis do original (padrão 2 s) podem virar um controle de ritmo guiado por esses cabeçalhos.

## Páginas

- Lidas: índice, `manager-ads`, `manager-camp`, os 23 utilitários de Ads e 5 guias auxiliares (escopo de alvo, listas multilinha, estados de processamento, atualização de dados, configuração de execução).
- O índice lista 23 utilitários de Ads, não 24.
- Nenhuma página do eztool ficou sem abrir (houve limite temporário do serviço de busca; todas abriram na segunda tentativa).
- Referência da Meta que não abriu: `business/client_ad_accounts` e `business/business_invoices`.
