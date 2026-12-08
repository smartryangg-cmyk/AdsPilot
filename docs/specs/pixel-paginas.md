# AdsPilot — Especificação funcional: Pixel e Páginas

Fonte: documentação pública do eztool.vn (índice em `/docs`, páginas em `/vi/applications/*` e `/vi/features/*`), lida em 2026-12-08.
Tudo abaixo é descrição com palavras próprias; os rótulos em vietnamita são apenas os nomes originais dos itens de interface.
Onde a página não informa algo, está escrito **não documentado**.

Legenda da coluna "API oficial":

- **endpoint** — existe caminho na Graph API / Pages API / Marketing API (alvo: v26.0).
- **verificar** — o endpoint ou o parâmetro é provável, mas precisa ser confirmado na referência da versão v26.0 antes de implementar.
- **não disponível na API oficial** — o eztool faz isso por sessão de navegador/métodos internos; não há equivalente com token oficial.
- **fora do escopo** — uso abusivo (engajamento em massa em conteúdo de terceiros, coleta de UIDs de pessoas, spam). Não implementar.
- **local** — recurso do próprio app (sem chamada à Meta).

Páginas lidas: 41 (1 índice, 2 telas de gestão, 7 utilitários de Pixel, 21 utilitários de Página, 3 apps de Página, 7 apps/telas de conteúdo). Nenhuma ficou sem abrir (10 falharam por limite de taxa na primeira tentativa e abriram na segunda).

---

## 0. Notas gerais de implementação (API oficial)

- Operações de Página exigem **Page access token** (obtido em `GET /me/accounts?fields=id,name,access_token,tasks`), não o token de usuário. Operações de BM/Pixel usam token de usuário ou de System User com `business_management` / `ads_management`.
- Permissões prováveis: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_metadata`, `pages_manage_engagement`, `pages_read_user_content`, `pages_messaging`, `business_management`, `ads_management` (verificar lista exata por recurso).
- O eztool oferece em vários utilitários um seletor de "API" (Metasuite, Graph, Graph2, Auto, GraphQL, "API antiga", API 1/2/3). São métodos internos dele. No AdsPilot existe um único caminho: Graph API oficial. Esses seletores não devem ser reproduzidos.
- Três utilitários do eztool pedem a **senha da conta do Facebook** (Share Page, Thoát Page, Xóa Page khỏi BM) e um aceita senha opcional (username em Đổi thông tin Page). O AdsPilot nunca deve pedir nem armazenar senha do Facebook.
- Padrão comum de execução documentado nas páginas lidas: o usuário seleciona linhas na grade, configura o utilitário no painel lateral, clica em iniciar (Bắt đầu) e acompanha o estado e a mensagem por linha na coluna de progresso (Tiến trình). Falha em um item não desfaz os itens já concluídos; a recomendação é reexecutar só os que falharam. Em listas coladas (um valor por linha), linhas vazias, duplicadas ou inválidas são descartadas.
- Lotes: onde o eztool cita "grupos de até 50" no modo Graph, o equivalente oficial é a Batch API (`POST /` com `batch=[...]`, máx. 50 operações por requisição).

---

## 1. Colunas das grades

### 1.1 Grade de Pixel (Quản lý Pixel)

Finalidade documentada: listar os Pixels com o BM dono, o nível de permissão e a quantidade de recursos ligados, para escolher o Pixel antes de adicionar, remover ou compartilhar acesso.

| # | Coluna original | Nome em português | Significado documentado | API oficial |
|---|---|---|---|---|
| 1 | Trạng thái | Status | Estado do Pixel no último carregamento. Valores possíveis: não documentado | `GET /{pixel-id}?fields=is_unavailable,last_fired_time`; atividade em `GET /{pixel-id}/stats` |
| 2 | Tên Pixel | Nome do Pixel | Nome de exibição | campo `name` |
| 3 | ID Pixel | ID do Pixel | Identificador do Pixel | campo `id` |
| 4 | ID Asset | ID do ativo | Identificador do ativo (sem mais detalhes) | não disponível na API oficial (verificar; pode ser um ID interno do Business Suite) |
| 5 | BM | BM | BM relacionado pelo qual o Pixel foi carregado | BM usado na listagem: `GET /{bm-id}/owned_pixels` e `GET /{bm-id}/client_pixels` |
| 6 | ID BM Gốc | ID do BM de origem | ID do BM dono original do Pixel | `owner_business{id}` |
| 7 | Tên BM Gốc | Nome do BM de origem | Nome do BM dono | `owner_business{name}` |
| 8 | Quyền | Permissão | Nível de permissão atual sobre o Pixel. Níveis: não documentado | `GET /{pixel-id}/assigned_users?business={bm-id}` → `tasks` do usuário atual (verificar) |
| 9 | Người dùng | Usuários | Quantidade de usuários atribuídos | contagem de `GET /{pixel-id}/assigned_users?business={bm-id}` |
| 10 | TKQC | Contas de anúncio | Quantidade de contas de anúncio com o Pixel compartilhado | contagem de `GET /{pixel-id}/shared_accounts?business={bm-id}` |
| 11 | Đối tác | Parceiros | Quantidade de BMs parceiros | contagem de `GET /{pixel-id}/shared_agencies` |
| 12 | Tiến trình | Progresso | Estado e mensagem da última execução naquela linha | local |

Observações documentadas: as contagens só são completas dentro do alcance de permissão e dos dados já carregados. Filtros, busca, abas, botões e menu de contexto: não documentado nesta página (ficam em guias gerais de grade, fora desta parte).

Listagem alternativa por conta de anúncio: `GET /act_{id}/adspixels?fields=id,name,owner_business,is_unavailable,last_fired_time,creation_time`.

### 1.2 Grade de Página (Quản lý Fanpage)

Finalidade documentada: reunir as Páginas com papel, BM relacionado, dados de tamanho e atividade, e acompanhar o processamento por Página.

| # | Coluna original | Nome em português | Significado documentado | API oficial |
|---|---|---|---|---|
| 1 | Trạng thái | Status | Resultado da verificação de status; só é consultado quando a opção "Trạng thái" está marcada na configuração avançada de dados. Sem ela, numa lista nova recebe o valor da coluna de visibilidade | derivar de `is_published` e da validade do token; estados "desativada"/"aguardando exclusão": verificar |
| 2 | Tên Page | Nome da Página | Nome de exibição | `name` |
| 3 | Page ID | ID da Página | Identificador principal | `id` |
| 4 | UID Page | UID da Página | Identificador alternativo da Página, quando a fonte fornece | não disponível na API oficial (verificar) |
| 5 | Quyền riêng tư | Visibilidade | Valores citados: pública (Công khai), despublicada (Huỷ đăng), desativada (Vô hiệu hoá), aguardando exclusão (Chờ xoá) | `is_published` cobre pública/despublicada; os outros dois estados: não disponível na API oficial (verificar) |
| 6 | Ghi chú | Nota | Nota da Página nos dados carregados | local |
| 7 | Quyền | Permissão | Papel/nível de permissão do usuário na Página | `tasks` em `GET /me/accounts` (MANAGE, CREATE_CONTENT, MODERATE, MESSAGING, ADVERTISE, ANALYZE) |
| 8 | BM | BM | BM que possui ou gerencia a Página; pode ficar vazio sem permissão | campo `business{id,name}`; listagem por BM: `GET /{bm-id}/owned_pages`, `GET /{bm-id}/client_pages` |
| 9 | Admin | Admins | Quantidade de administradores registrados | contagem de `GET /{page-id}/assigned_users?business={bm-id}`; `GET /{page-id}/roles` só em Páginas clássicas (verificar) |
| 10 | Ngày tạo | Data de criação | Data de criação | não disponível na API oficial (verificar) |
| 11 | Like | Curtidas | Número de curtidas (último carregamento, não tempo real) | `fan_count` |
| 12 | Follow | Seguidores | Número de seguidores (último carregamento) | `followers_count` |
| 13 | Loại | Tipo | Tipo da Página | `category` / `category_list` (verificar se é isso que a coluna representa) |
| 14 | SL Post | Qtde. de posts | Quantidade de posts registrada | contar paginando `GET /{page-id}/published_posts` (parâmetro `summary=total_count`: verificar) |
| 15 | Page Tích | Página verificada | Estado do selo de verificação | `verification_status` |
| 16 | Page Live | Página ativa | Estado de atividade registrado | derivar de resposta válida do nó + `is_published` (verificar) |
| 17 | Chất lượng | Qualidade | Informação de qualidade da Página (texto em inglês vindo do Facebook, ex.: sem problemas) | não disponível na API oficial (verificar) |
| 18 | Đề xuất | Recomendação | Estado de elegibilidade para recomendação (ex.: ativo) | não disponível na API oficial (verificar) |
| 19 | Kiếm tiền | Monetização | Estado/capacidade de monetização ou conteúdo de marca; valores: não documentado | não disponível na API oficial (verificar) |
| 20 | Tiến trình | Progresso | Estado e mensagem da última execução naquela linha | local |

Comportamentos documentados da grade de Página:

- Existe uma "configuração avançada de dados" (Cấu hình dữ liệu nâng cao) com a opção de verificar status. Ao recarregar linhas com a opção desmarcada, o valor anterior de status é mantido.
- Like, Follow e quantidade de posts são o último valor carregado.
- Se uma Página ou número parecer ausente ou zerado, a orientação é atualizar antes de concluir.
- Filtros, busca, abas, menu de contexto, limites: não documentado nesta página.

Campos recomendados numa única chamada: `GET /me/accounts?fields=id,name,access_token,tasks,category,category_list,fan_count,followers_count,is_published,verification_status,business{id,name},link,picture{url}`.

---

## 2. Utilitários de Pixel (7)

| Nome original | Nome em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Chỉ định người dùng | Atribuir usuários | Atribui um ou mais usuários a cada Pixel selecionado | Lista de UIDs de usuário, um por linha (duplicados/inválidos descartados). Nível de permissão a conceder: não documentado. Conferir antes o BM de origem do Pixel | Por Pixel: quantidade de UIDs atribuídos ou o erro; um Pixel com falha não afeta os demais | `POST /{pixel-id}/assigned_users` (`user`, `tasks`, `business`). A API usa ID de usuário do BM (business-scoped) ou System User, não UID de perfil; lista de usuários em `GET /{bm-id}/business_users`. Valores de `tasks`: verificar |
| Chia sẻ cho TKQC | Compartilhar com contas de anúncio | Compartilha cada Pixel selecionado com uma ou mais contas de anúncio | Lista de IDs de conta, um por linha; aceita com ou sem prefixo `act_`; duplicados/inválidos descartados | Cada conta é verificada antes; total de sucessos e falhas; progresso por conta | `POST /{pixel-id}/shared_accounts` (`account_id`, `business`) |
| Gỡ đối tác | Remover parceiro | Remove um ou mais BMs parceiros de cada Pixel selecionado | Lista de IDs de BM parceiro, um por linha | Total de removidos e de falhas; progresso por parceiro. Não é desfeito automaticamente | `DELETE /{pixel-id}/agencies` (`business`, `agency_id`) — verificar; leitura em `GET /{pixel-id}/shared_agencies` |
| Gỡ người dùng | Remover usuários | Remove um ou mais usuários de cada Pixel selecionado | Lista de UIDs, um por linha | Total de removidos e de falhas; progresso por UID | `DELETE /{pixel-id}/assigned_users` (`user`, `business`) |
| Gỡ TKQC | Remover contas de anúncio | Desfaz o vínculo entre cada Pixel selecionado e as contas informadas | Lista de IDs de conta de anúncio, um por linha | Total de removidas e de falhas. Aviso: a conta pode deixar de usar o Pixel | `DELETE /{pixel-id}/shared_accounts` (`account_id`, `business`) |
| Share Pixel | Compartilhar Pixel (com BM) | Compartilha um Pixel com um BM recebedor, para as contas de anúncio selecionadas (a página é ambígua sobre o papel das contas) | Pixel ID (só numérico); BM ID recebedor (só numérico); seleção de contas de anúncio relacionadas | não documentado | `POST /{pixel-id}/agencies` (`business`, `agency_id`, `permitted_tasks`) + `POST /{pixel-id}/shared_accounts` — verificar |
| Thêm đối tác | Adicionar parceiro | Adiciona um ou mais BMs parceiros a cada Pixel selecionado | Lista de IDs de BM parceiro, um por linha (vazias/duplicadas/inválidas descartadas). Permissões concedidas ao parceiro: não documentado | Total de sucessos e falhas, por ID e por Pixel | `POST /{pixel-id}/agencies` (`business`, `agency_id`, `permitted_tasks`) — verificar |

Não documentado em nenhum utilitário de Pixel: limites de quantidade, atrasos, concorrência, textos de erro.

Extras da API oficial que o eztool **não** documenta (podem enriquecer o AdsPilot): criar Pixel (`POST /{bm-id}/adspixels` ou `POST /act_{id}/adspixels` com `name`); estatísticas de eventos (`GET /{pixel-id}/stats?aggregation=event`).

---

## 3. Utilitários de Página (21)

| Nome original | Nome em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Add Page vào BM | Adicionar Página ao BM | Coloca as Páginas selecionadas no BM informado. Não atribui usuários nem parceiros depois | BM ID de destino (só número); seletor de método interno (padrão automático). Exige permissão na Página e no BM | Resultado próprio por Página; mensagem de falha genérica. Lotes de até 50 no modo Graph | `POST /{bm-id}/owned_pages` (`page_id`) para reivindicar; `POST /{bm-id}/client_pages` (`page_id`, `permitted_tasks`) para pedir acesso |
| Bật / Tắt tin nhắn | Ligar/desligar mensagens | Liga ou desliga o recebimento de mensagens das Páginas selecionadas. Não mexe em respostas automáticas nem apaga conversas | Opção Ligar (padrão) ou Desligar; a escolha fica salva | Sucesso: mensagem de "ligado" ou "desligado" após confirmação do Facebook; falha: mensagem genérica. Páginas com sucesso mantêm o novo estado | `POST /{page-id}/settings` com `option={"USERS_CAN_MESSAGE":true/false}` — verificar (suporte na nova experiência de Páginas) |
| Cấp quyền cho User trong Bm | Dar permissão a usuário do BM | Atribui ou remove permissões de Página para usuários do BM que contém a Página | Alvo: eu mesmo / todos / por nome / por ID (nome ou ID de usuário do BM, um por linha; nome casa parcialmente). Ação: atribuir ou remover. Ao atribuir: seletor de permissões do ativo (padrão: controle total). Remover tira todas as permissões | Cada usuário é processado de forma independente; status e mensagens: não documentado | `POST /{page-id}/assigned_users` (`user`, `tasks`, `business`); `DELETE /{page-id}/assigned_users` (`user`, `business`); usuários em `GET /{bm-id}/business_users` |
| Chấp nhận Page | Aceitar Página | Aceita convites pendentes de Página da conta do Facebook selecionada | Modo: aceitar todos ou por Page ID (um por linha); seletor de método interno (3 opções); atraso entre lotes em segundos (mín. 0). Botão de parar | Listas separadas de Páginas com sucesso e com falha; ID sem convite, expirado ou sem permissão vira falha | não disponível na API oficial |
| Chỉ định đối tác | Atribuir parceiro | Compartilha as Páginas com um ou mais BMs parceiros, ou gera links de compartilhamento por Página | Forma: por ID (padrão) ou por link. Por ID: lista de BM IDs numéricos, um por linha; o parceiro recebe conjunto fixo e amplo de permissões. Por link: quantidade de links por Página (mín. 1, padrão 1), permissão (administrador — padrão — ou acesso parcial), atraso entre links em segundos (padrão 2, aceita 0) | Por ID: Página só conta como sucesso se todos os parceiros entrarem; lotes de até 50 por parceiro. Por link: cada link é gravado como linha "ID da Página + link". Sem troca automática de método em falha | Por ID: `POST /{page-id}/agencies` (`business`, `permitted_tasks`) — verificar. Por link: não disponível na API oficial |
| Đổi Avatar & Cover | Trocar avatar e capa | Troca ou remove a foto de perfil e a capa; no envio, sorteia uma imagem válida da pasta escolhida para cada Página | Ações combináveis (ao menos uma): enviar avatar, enviar capa, remover avatar, remover capa. Pasta de imagens para cada envio ativo (a lista vale só para a sessão). Ordem: remover avatar, remover capa, enviar avatar, enviar capa | Sucesso, falha ou ignorado (remoção sem imagem existente). Avatar novo aparece na grade. Falha numa ação não impede as outras | Avatar: `POST /{page-id}/picture` (verificar parâmetros). Capa: enviar foto com `POST /{page-id}/photos` (não publicada) e depois `POST /{page-id}` com `cover={photo-id}`. Remover avatar/capa: não disponível na API oficial (verificar) |
| Đổi tên Page | Renomear Página | Renomeia várias Páginas a partir de uma lista de nomes | Lista de novos nomes (multilinha); modo de distribuição e tratamento quando a lista acaba (opções: não documentado); seletor de método interno; campo de confirmação quando solicitado | Página cujo nome já é igual é ignorada; nome inadequado ou Página não elegível é recusada; mensagem de falha genérica | não disponível na API oficial (`name` não é campo atualizável; verificar) |
| Đổi thông tin Page | Alterar informações da Página | Atualiza em lote: bio, endereço, categoria, e-mail, telefone, apelidos, links, nome de usuário e botão de ação. Detalhes na seção 3.1 | Ver seção 3.1 | Ver seção 3.1 | `POST /{page-id}` para `about`, `location`, `category_list`, `emails`, `phone`, `website`; botão de ação: `POST /{page-id}/call_to_actions` (verificar); apelidos e nome de usuário: não disponível na API oficial (verificar) |
| Huỷ đăng Page | Despublicar Página | Tira as Páginas selecionadas do ar para visitantes. Não apaga conteúdo | Nenhuma além da seleção | A coluna de visibilidade passa a mostrar "despublicada"; demais mensagens: não documentado | `POST /{page-id}` com `is_published=false` |
| Kích hoạt lại Page | Reativar Página | Republica ou reativa Páginas despublicadas, desativadas ou aguardando exclusão (reativar cancela a exclusão) | Nenhuma além da seleção; conferir antes a coluna de visibilidade | Páginas públicas ou em estado não suportado são ignoradas; após sucesso, recarrega os dados habilitados | Despublicada → `POST /{page-id}` com `is_published=true`. Desativada / aguardando exclusão: não disponível na API oficial |
| Kiểm tra chất lượng và đề xuất | Verificar qualidade e recomendação | Lê o estado atual das Páginas e preenche as colunas Qualidade e Recomendação | Nenhuma | Atualiza as duas colunas e resume ambas no progresso; textos em inglês como vêm do Facebook. Em erro, valores salvos não mudam | não disponível na API oficial (verificar) |
| Share Page | Compartilhar Página (convidar admins) | Convida um ou mais UIDs para administrar a Página | Lista de UIDs numéricos, um por linha; senha da conta do Facebook que executa | Mensagem de falha genérica; sucesso: não documentado. O convidado pode precisar aceitar | não disponível na API oficial (exige senha; não implementar). Alternativa dentro de BM: `POST /{page-id}/assigned_users` |
| Tạo Page | Criar Página | Cria Páginas em lote a partir de uma lista de nomes, na conta selecionada | Quantidade (> 0); atraso após cada criação em segundos (≥ 0); lista de nomes, um por linha; leitura em ordem (padrão) ou aleatória; ao acabar a lista: recomeçar (padrão) ou parar; sufixo aleatório automático | Cada tentativa consome uma linha; sucesso mostra o Page ID; resumo com sucessos, falhas e ignorados | não disponível na API oficial; criação em massa com nomes sorteados: fora do escopo |
| Thêm Instagram vào Page | Vincular Instagram à Página | Vincula uma conta de Instagram a cada Página selecionada, a partir de uma lista de contas importadas | Seleção de contas de Instagram (lista compartilhada com a área de BM); importação de contas | Status na tabela de Instagram: vinculando, vinculado ou erro; Página que já tem Instagram é ignorada; não sobrescreve vínculo | não disponível na API oficial (usa login do Instagram; não implementar). Leitura do vínculo: `GET /{page-id}?fields=instagram_business_account,connected_instagram_account` |
| Thêm vào nhóm tài sản | Adicionar a grupo de ativos | Adiciona Páginas a um grupo de ativos do BM; opcionalmente transfere antes a Página para outro BM | ID do grupo de ativos (obrigatório); seletor de método interno; opção "transferir para BM" com BM ID de destino | Mensagem de falha genérica; lotes de até 50; uma Página com erro não para as outras | `POST /{business-asset-group-id}/contained_pages` (`asset_id`) — verificar; transferência: `POST /{bm-id}/owned_pages` |
| Thoát Page | Sair da Página | Remove a própria conta dos papéis de administração da Página (precisa haver outro admin) | Senha da conta do Facebook que executa | Mensagem de falha genérica; caso de verificação exigida pelo Facebook | não disponível na API oficial (exige senha; não implementar). Dentro de BM: `DELETE /{page-id}/assigned_users` com o próprio usuário — verificar |
| Xóa bài viết | Excluir posts | Carrega os posts gerenciáveis de cada Página e os exclui conforme o escopo | Modo: todos ou limitado a N posts (N > 0, padrão 10); seletor de método interno; atraso entre lotes em ms (≥ 0, padrão 1000), lotes de até 10 posts. Sem filtros por data/conteúdo; stories e rascunhos não entram | Por Página: contadores de carregados, excluídos e com erro; lista de erros com ID do post e mensagem; Página vira "falha" se houver ao menos um erro. Timeout interrompe | `GET /{page-id}/published_posts` + `DELETE /{post-id}` (Batch API para lotes) |
| Xóa đối tác | Remover parceiro | Remove todos os BMs parceiros da Página, ou só os filtrados | Escopo: todos / por ID / por nome; condição conforme o escopo; método de remoção (opções: não documentado) | Número de itens processados por Página; ID/nome sem correspondência termina com 0 processados, sem erro; duas mensagens de falha (remoção e obtenção de acesso) | `GET /{page-id}/agencies` + `DELETE /{page-id}/agencies` (`business`) — verificar |
| Xoá mô tả vị trí | Remover descrição de localização | Apaga a descrição de localização definida na Página; não mexe no endereço | Nenhuma | Sucesso quando o Facebook confirma; falha com a causa indicada | `POST /{page-id}` com `store_location_descriptor` vazio — verificar |
| Xóa Page khỏi BM | Remover Página do BM | Remove a Página do BM dono | Senha da conta do Facebook que executa | não documentado | `DELETE /{bm-id}/pages` (`page_id`) — sem senha |
| Xóa QTV Page | Remover admins da Página | Remove administradores da Página | Escopo: todos ou por nome (palavra-chave). A Página precisa continuar com gestor adequado | não documentado | Usuários de BM: `GET /{page-id}/assigned_users?business={bm-id}` + `DELETE /{page-id}/assigned_users` (`user`). Admins fora de BM: não disponível na API oficial (`/{page-id}/roles` só em Páginas clássicas; verificar) |

### 3.1 Detalhe: Đổi thông tin Page (Alterar informações da Página)

Controles gerais (por item, cada um ligado separadamente; ao menos um ativo, com pelo menos uma linha válida):

- Lista multilinha, um valor por linha; contador de linhas não vazias.
- Leitura dos dados: em ordem (padrão, seguindo a ordem das Páginas selecionadas) ou aleatória.
- Quando os dados acabam: recomeçar a lista (padrão) ou pular só aquele item nas Páginas seguintes.
- Botão de pré-visualização mostra a distribuição: avatar, nome, ID e uma coluna por item ativo.
- Ordem de execução por Página: bio, endereço, categoria, e-mail, telefone, apelidos, links, nome de usuário, botão de ação, com 2 s entre itens. Se um item falha, a Página para ali; o que já foi aplicado não é desfeito.

| Item original | Em português | Formato de entrada documentado | API oficial |
|---|---|---|---|
| Tiểu sử | Bio | Cada linha é a bio completa | `POST /{page-id}` `about` |
| Địa chỉ | Endereço | Três partes separadas por barra vertical: endereço, cidade, CEP. Cidade obrigatória; CEP opcional; pode-se informar só a cidade | `POST /{page-id}` `location` (`street`, `city`/`city_id`, `zip`); busca do ID de cidade: verificar |
| Hạng mục | Categoria | Uma palavra-chave por linha; o módulo procura a categoria | `POST /{page-id}` `category_list`; catálogo em `GET /fb_page_categories` |
| Email | E-mail | Um por linha; validade decidida pelo Facebook | `POST /{page-id}` `emails` |
| Phone | Telefone | Um por linha; o sinal de mais inicial é removido | `POST /{page-id}` `phone` |
| Biệt danh | Apelidos | Um por linha; opção de remover todos os anteriores antes (padrão desligada) | não disponível na API oficial (verificar) |
| Liên kết | Links | Um por linha, com http:// ou https://, sem credenciais; opção de remover os anteriores (padrão desligada) | `POST /{page-id}` `website` (um único site); lista de vários links: verificar |
| Tên người dùng | Nome de usuário | Um por linha (letras sem acento, dígitos, pontos); opção de sufixo numérico automático (até 5 tentativas); botão de checar disponibilidade; senha opcional | não disponível na API oficial (verificar); nunca pedir senha |
| Nút hành động | Botão de ação | Linha no formato código + barra vertical + valor. Códigos: SIGNUP, ORDER, TICKETS, MESSAGE (sem valor), CALL (telefone com código do país), EMAIL, CONTACT, LEARN, WATCH, GAME (os demais recebem link) | `POST /{page-id}/call_to_actions` (`type`, `web_url`, `intl_number_with_plus`, `email_address`) — verificar tipos aceitos |

---

## 4. Apps de Página (3)

| Nome original | Nome em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Quản lý tin nhắn | Caixa de mensagens | Centraliza conversas de várias Páginas para responder, classificar e guardar dados de atendimento. Detalhes na seção 4.1 | Ver 4.1 | Ver 4.1 | `GET /{page-id}/conversations`, `POST /{page-id}/messages` e correlatos (ver 4.1) |
| Quét UID tương tác | Varredura de UIDs de interação | Coleta UIDs de pessoas que reagiram ou comentaram em posts de Páginas (por ID ou link), com nome e gênero, e exporta CSV | Lista de Páginas, máximo por Página, origem (tudo / reações / comentários), intervalo | UIDs únicos por Página, com origem da interação | **fora do escopo** (raspagem de dados de pessoas) |
| Tự động theo dõi | Seguir automaticamente | Usa várias Páginas próprias para seguir uma lista de Páginas de destino | Páginas de origem, lista de destinos, atraso mín./máx., concorrência (1 a 20, padrão 3), ordem | Sucessos e falhas por Página de destino | **fora do escopo** (seguir em massa) |

### 4.1 Detalhe: Quản lý tin nhắn (Caixa de mensagens)

Layout documentado: seletor de Páginas (com confirmação por botão de aplicar) e filtro "todas as Páginas"; lista de conversas com abas Inbox, Não lidas, Concluídas e Spam e campo de busca; painel da conversa com caixa de envio; coluna de informações (dados públicos do cliente, etiquetas, notas, mídias/arquivos/links trocados); painel de status de pedido. Colunas de grade: não documentado.

| Função | Descrição documentada | API oficial |
|---|---|---|
| Listar conversas | Por Página, com recarga manual | `GET /{page-id}/conversations?platform=messenger&fields=participants,updated_time,unread_count,snippet` (`folder`: verificar valores) |
| Ler mensagens | Conversa aberta | `GET /{conversation-id}/messages?fields=message,from,created_time,attachments` |
| Enviar mensagem | Texto, anexo de arquivo, imagem, GIF, emoji, resposta a uma mensagem específica | `POST /{page-id}/messages` (`recipient.id` = PSID, `messaging_type=RESPONSE`); anexos via `POST /{page-id}/message_attachments`; janela de 24 h (tag `HUMAN_AGENT` até 7 dias); responder a mensagem específica (`reply_to`): verificar |
| Marcar não lida / lida | Ação na conversa | `sender_action=mark_seen` marca como vista; "marcar não lida": não disponível na API oficial (controlar localmente) |
| Mover para Concluídas / Spam | Ação na conversa | não disponível na API oficial (verificar); pastas locais |
| Excluir conversa | Ação sensível | não disponível na API oficial |
| Etiquetas | Por cliente | `POST /{page-id}/custom_labels`, `POST /{label-id}/label` (`user` = PSID) — ou local |
| Notas | Por cliente | local |
| Respostas salvas | Atalho (mín. 3 caracteres), texto, imagem, personalização por Página | local (`GET /{page-id}/saved_message_responses`: verificar) |
| Dados públicos do cliente | Coluna de informações | `GET /{psid}?fields=first_name,last_name,profile_pic` |
| Pedido | Criar (valor e moeda obrigatórios; nome, descrição e até 3 imagens PNG/JPG opcionais), atualizar status, cancelar (notifica o cliente, sem desfazer) | não disponível na API oficial (verificar) |
| Tempo real | não documentado | Webhooks da Página (`messages`, `messaging_postbacks`) |

Mensagens de falha documentadas: uma para envio e uma para atualização de pedido. Agendamento, atrasos, limites, variáveis: não documentado. Aviso documentado: não guardar senhas, códigos ou dados de pagamento em notas e respostas salvas.

Extra não documentado no eztool: bloquear pessoa na Página (`POST /{page-id}/blocked`, `user` = PSID).

---

## 5. Conteúdo: telas e apps (7)

| Nome original | Nome em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Khung soạn nội dung | Editor de conteúdo | Editor compartilhado entre publicação e biblioteca: escrever, pré-visualizar e preparar o post | Abas escrever / pré-visualizar; modelos (spin, shortcode, hashtag); mídia com ordenação; link anexado; fundo para texto curto; lista de posts, cada um com conteúdo próprio. Com link anexado, mídia e fundo ficam bloqueados | Sem status por item. Spin é sorteado a cada pré-visualização e a cada publicação | local |
| Kho ảnh và video | Acervo de fotos e vídeos | Escolher mídias salvas ou enviar novas (guardadas no Google Drive) para uso em posts e respostas | Enviar arquivo, recarregar, adicionar selecionados, editar tudo (reordenar, texto alternativo, remover do conteúdo), excluir selecionados (vai para a lixeira do Drive) | Miniaturas e ordem; em falha de um arquivo, opção de pular o post ou seguir com os demais | local (armazenamento próprio). Opcional na Meta: `GET/POST /act_{id}/adimages`, `/act_{id}/advideos` |
| Danh sách và quản lý bài viết | Lista e gestão de posts | Guia comum das telas de posts: escolher a fonte, buscar, filtrar, selecionar e agir em lote | Fonte (conta, Página ou Grupo); busca só no que já foi carregado; filtros por status, período e tipo; carregar mais; selecionar tudo (inclui o que for carregado depois); desmarcar | Cada post atualizado individualmente; post com erro permanece selecionado | Página: ver "Quản lý bài trang". Grupo e perfil pessoal: não disponível na API oficial |
| Đăng bài trang | Publicar na Página | Prepara vários posts e publica em uma ou mais Páginas, com agendamento, rascunho, comentários e ações pós-publicação. Detalhes em 5.1 | Ver 5.1 | Ver 5.1 | `POST /{page-id}/feed`, `/photos`, `/videos`, `/video_reels` e correlatos (ver 5.1) |
| Quản lý bài trang | Gerenciar posts da Página | Acompanha posts publicados, agendados e rascunhos de várias Páginas, com ações em lote. Detalhes em 5.2 | Ver 5.2 | Ver 5.2 | `GET /{page-id}/published_posts`, `/scheduled_posts`; `POST`/`DELETE /{post-id}` (ver 5.2) |
| Thư viện nội dung | Biblioteca de conteúdo | Guarda e organiza posts reutilizáveis (no Google Drive conectado). Não publica sozinha. Detalhes em 5.3 | Ver 5.3 | Sem status por item | local |
| Trả lời tự động | Resposta automática | Responde automaticamente comentários ainda sem resposta na própria Página, por tarefas. Detalhes em 5.4 | Ver 5.4 | Ver 5.4 | `GET /{post-id}/comments`, `POST /{comment-id}/comments`, `POST /{comment-id}/likes` (ver 5.4) |

### 5.1 Detalhe: Đăng bài trang (Publicar na Página)

Layout documentado: lista de posts preparados; lista de Páginas de destino (reordenável; janela de seleção com busca por nome ou ID); configurações avançadas; configuração de publicação (o que fazer quando um arquivo falha e intervalos entre posts/Páginas — unidade e padrão: não documentado); painel de progresso por Página e por linha. Rascunho, arquivos e último painel ficam salvos localmente.

| Função | Descrição documentada | API oficial |
|---|---|---|
| Post de texto / link | Texto com modelos (spin, variáveis, hashtags) | `POST /{page-id}/feed` (`message`, `link`) |
| Fotos | 1 a 5 arquivos por post; envio em lote agrupa N arquivos por post; opção de usar o nome do arquivo como texto | `POST /{page-id}/photos` (`published=false`) e depois `POST /{page-id}/feed` com `attached_media` |
| Vídeo único | Vira Reel | `POST /{page-id}/video_reels` (fases de upload); vídeo comum: `POST /{page-id}/videos` |
| Carrossel | 1 a 5 imagens ou vídeos, com botão de ação e link; exige conta de anúncio e o modo "Business"; não combina com rascunho, agendamento ou story | `POST /{page-id}/feed` com `child_attachments` + `link` + `call_to_action` — verificar |
| Mídia da conta de anúncio | Escolher imagem ou vídeo da biblioteca da conta | `GET /act_{id}/adimages`, `GET /act_{id}/advideos` |
| Fundo colorido | Para post de texto | não disponível na API oficial (verificar) |
| Compartilhar no Story | Só em post imediato sem fundo | `POST /{page-id}/photo_stories`, `/video_stories` — verificar |
| Rótulo de IA | Marca o post como feito com IA | não disponível na API oficial (verificar) |
| Rascunho | Salvar sem publicar | `POST /{page-id}/feed` com `published=false` e `unpublished_content_type=DRAFT` — verificar |
| Agendamento | Data por calendário e hora HH:mm; de 20 minutos a 29 dias à frente | `published=false` + `scheduled_publish_time` (a Meta aceita cerca de 10 min a 30 dias; verificar) |
| Comentário após publicar | Texto e mídia, com tempo de espera em segundos; identidade: a Página do post ou outra | `POST /{post-id}/comments` (`message`, `attachment_url`) com o token da própria Página. Comentar com outras identidades: fora do escopo |
| Reagir após publicar | Uma reação por post, com várias identidades (perfil e Páginas), atraso padrão de 1 a 3 s | **fora do escopo** (engajamento artificial com múltiplas identidades). A Página curtir o próprio post: `POST /{post-id}/likes` |
| Compartilhar em grupos | Seleção de grupos por identidade ou lista de IDs; pausa | **fora do escopo** / não disponível na API oficial (Groups API descontinuada) |
| Publicar no perfil pessoal | Quando nenhuma Página é escolhida | não disponível na API oficial |
| Rechecagem | Confirma resultados pendentes sem recriar post; para vídeo, até 6 tentativas (cerca de 55 s); confirmação de agendamento de vídeo até cerca de 3 min | `GET /{post-id}`; vídeo: `GET /{video-id}?fields=status` |
| Retentativa | Menu de ações: checar não confirmados, repetir linhas com erro elegíveis, publicar pendentes selecionados | local |

Status por linha documentados: publicado; rascunho salvo; agendado; concluído; resultado não confirmado (nem sucesso nem falha, pede checagem); aguardando processamento do vídeo; aguardando confirmação do agendamento do vídeo; reagindo (x/x); compartilhando em x/x grupos. Falhas: publicação, envio de imagem, comentário (sem nova tentativa automática). Concorrência e formatos/tamanhos de mídia: não documentado.

### 5.2 Detalhe: Quản lý bài trang (Gerenciar posts da Página)

| Função | Descrição documentada | API oficial |
|---|---|---|
| Filtros | Página, período, status (rascunho, aguardando publicação; demais valores: não documentado) | `GET /{page-id}/published_posts`, `GET /{page-id}/scheduled_posts` (`since`/`until`); rascunhos: verificar |
| Filtro por tipo | Foto, texto, link, ao vivo, reel | campos `attachments{media_type,type}`, `status_type`; `GET /{page-id}/live_videos`, `/video_reels` — verificar |
| Visualizações | Lista, calendário semanal, calendário mensal, botão "hoje" | local |
| Rascunho → publicar agora | Com confirmação e contagem | `POST /{post-id}` com `is_published=true` |
| Rascunho → agendar | Data + hora HH:mm, de 20 min a 29 dias | `POST /{post-id}` com `scheduled_publish_time` — verificar |
| Agendado → reagendar | Nova data e hora | `POST /{post-id}` com `scheduled_publish_time` |
| Agendado → rascunho | Com confirmação | verificar (sem garantia de suporte) |
| Excluir em lote | Pelo menu de ações, quando permitido; pode ser irreversível | `DELETE /{post-id}` (Batch API) |

Resultado: resumo por ação com sucessos e erros; post com sucesso some ou muda de status; post com erro permanece na lista. Duas mensagens de falha documentadas (publicar rascunho; mover para rascunho). Colunas da lista, limites por lote e atrasos: não documentado.

### 5.3 Detalhe: Thư viện nội dung (Biblioteca de conteúdo) — tudo local

- Pré-requisito no eztool: conta do Google Drive conectada (com botão de desconectar que não apaga dados). No AdsPilot: armazenamento próprio.
- Pastas: "todo o conteúdo" e uma pasta padrão que não pode ser removida. Nome de pasta: não vazio, não repetido, até 100 caracteres. Excluir pasta move os posts para a padrão.
- Criar post: escolher pasta, texto e mídia, pré-visualizar, salvar. Editar e excluir pela lista.
- Limites: 20.000 caracteres e 10 arquivos por post; lista mostra os 500 posts mais recentes. Imagens JPG, PNG, WEBP, GIF até 10 MB; vídeos MP4, MOV, WEBM até 4 GB.
- Modelos: spin com sintaxe de colchetes e alternativas separadas por barra vertical (pode conter shortcodes); 7 grupos de spin prontos, com 5 variantes cada; shortcodes personalizados (nome, código, valor opcional; exemplos de código: marca, endereço, telefone, site); variáveis de sistema de data e hora; hashtags salvas.
- Uso na publicação: o post entra na lista do publicador como cópia independente.
- Uma terceira aba do painel é citada mas não nomeada: não documentado.

### 5.4 Detalhe: Trả lời tự động (Resposta automática em comentários da própria Página)

| Elemento | Descrição documentada | API oficial |
|---|---|---|
| Tarefa | Nome, uma Página, lista ordenada de respostas (texto e/ou imagem/vídeo); se várias casarem, usa a primeira | local |
| Escopo de comentários | Todos, ou por palavras-chave separadas por vírgula (ignora maiúsculas e acentos) | Leitura: Webhooks da Página (campo `feed`) ou `GET /{post-id}/comments?filter=stream&fields=id,message,from,attachment,created_time` |
| Condições | Comentário contém imagem, vídeo, link, telefone, e-mail (todas as ativas precisam casar) | filtro local sobre `message` e `attachment` |
| Só em posts específicos | Limita a posts escolhidos | local |
| Mencionar quem comentou | Nome no início da resposta, quando há dados | marcação com `@[id]`: verificar; nome em texto simples: sempre possível quando `from` vem na resposta |
| Curtir o comentário | Depois de responder; resultados registrados separadamente | `POST /{comment-id}/likes` |
| Responder | Texto com spin, shortcodes e hashtags; mídia do acervo | `POST /{comment-id}/comments` (`message`, `attachment_url` ou `attachment_id`) |
| Uma resposta por pessoa | Evita responder de novo quem já foi atendido | local |
| Execução | Iniciar, parar, ver log; status e última execução; só roda com a tela aberta | local (no AdsPilot, idealmente por webhook/servidor) |

Mensagens de falha documentadas: envio da imagem do comentário e curtida. Intervalo de verificação, limites e concorrência: não documentado. Permissões prováveis: `pages_manage_engagement`, `pages_read_user_content`.

---

## 6. Resumo de classificação

| Categoria | Itens | Com endpoint oficial (total ou parcial) | Não disponível na API oficial | Fora do escopo |
|---|---|---|---|---|
| Grade de Pixel | 12 colunas | 10 | 1 (ID Asset) + 1 local | 0 |
| Grade de Página | 20 colunas | 13 | 5 (UID Page, Data de criação, Qualidade, Recomendação, Monetização) + 2 locais | 0 |
| Utilitários de Pixel | 7 | 7 | 0 | 0 |
| Utilitários de Página | 21 | 14 | 7 (Aceitar Página, Renomear, Qualidade/recomendação, Share Page, Criar Página, Vincular Instagram, Sair da Página) | Criar Página em massa |
| Apps de Página | 3 | 1 (mensagens) | 0 | 2 (varredura de UIDs, seguir automático) |
| Conteúdo | 7 | 3 (publicar, gerenciar posts, resposta automática) | 0 (4 são locais) | partes do publicador: reações multi-identidade, compartilhar em grupos |

Itens marcados **verificar** antes de codar: `/{pixel-id}/agencies` (POST/DELETE), valores de `tasks` em `assigned_users`, `/{page-id}/settings`, `/{page-id}/picture` (POST), `/{page-id}/agencies`, `/{page-id}/call_to_actions`, `store_location_descriptor`, `contained_pages`, rascunhos (`unpublished_content_type`), janela de `scheduled_publish_time`, `photo_stories`/`video_stories`, `folder` em `conversations`, `saved_message_responses`, contagem de posts, estados "desativada"/"aguardando exclusão".
