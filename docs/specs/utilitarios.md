# Especificação funcional — utilitários avulsos, integrações e arquitetura

Fonte: documentação pública do eztool.vn (versão em vietnamita), lida em 2026-12-08.
Tudo abaixo é paráfrase em português. Rótulos originais da interface aparecem entre
parênteses, em vietnamita, só para referência. Onde a documentação não diz nada, está
escrito "não documentado" — nada foi completado por suposição.

Páginas lidas (todas abriram):

| Tema | URL |
|---|---|
| Índice | https://eztool.vn/docs |
| Processar texto | https://eztool.vn/vi/applications/module-text-tools |
| Consultar UID | https://eztool.vn/vi/applications/module-lookup-uid |
| Video Downloader | https://eztool.vn/vi/applications/module-video-downloader |
| Visão geral | https://eztool.vn/vi/guides/overview |
| Google Sheets | https://eztool.vn/vi/guides/settings-google-sheets |
| Notificações | https://eztool.vn/vi/guides/settings-notifications |
| Conta e aparência | https://eztool.vn/vi/guides/account-settings |
| Instalar extensão | https://eztool.vn/vi/guides/install-extension |
| Conexão da extensão | https://eztool.vn/vi/guides/extension-connection |
| Permissões da extensão | https://eztool.vn/vi/guides/extension-permissions |
| Versão da extensão | https://eztool.vn/vi/guides/extension-version |
| Política de dados do navegador/extensão | https://eztool.vn/vi/policies/browser-extension-data |
| EZHub (visão geral) | https://eztool.vn/vi/ezhub/overview |

Limitação do método: as páginas foram lidas por um extrator que resume o conteúdo, não
pelo HTML bruto. Detalhes finos de tela (rótulos de campos, valores padrão) que a
documentação não descreve em texto ficaram como "não documentado"; capturas de tela
das páginas não foram interpretadas.

---

## 1. Processar texto (Xử lý Text)

### Finalidade
Módulo avulso que transforma listas de texto (uma entrada por linha) dentro do próprio
site. Não altera nada no Facebook. Serve para normalizar dados antes de colá-los em
outros módulos.

### Estrutura da tela
- Barra de abas: uma aba por ferramenta (9 ferramentas).
- Área de entrada "Conteúdo" (Nội dung).
- Área de saída "Resultado" (Kết quả).
- Campos de parâmetro que mudam conforme a ferramenta: separador, posição, palavras-chave.
- Botão de processar (o rótulo exato não é documentado; a página fala só em "botão de
  processamento").
- Botão "Copy": copia o resultado.
- Botão "Limpar tudo" (Xóa tất cả): limpa o conteúdo da ferramenta atual.
- As caixas de Conteúdo e Resultado não quebram linhas longas; rolagem horizontal.
- Quebras de linha da entrada são preservadas.

### Opções compartilhadas
- Posições de campo começam em 1 (não em 0).
- O separador é digitado pelo usuário; nenhum separador padrão é documentado.
- Caixa "Remover duplicados" (Loại bỏ trùng lặp): disponível "onde se aplica"; a página
  não diz em quais ferramentas.
- Caixa "Não diferenciar maiúsculas/minúsculas" (Không phân biệt hoa/thường): disponível
  "onde se aplica"; a única associação explícita é com "Localizar e substituir".

### Lista completa de operações

A seção de ferramentas da página é uma lista com uma linha de descrição por ferramenta.
A coluna "Entradas e opções" abaixo contém apenas o que essa linha afirma ou implica
diretamente.

| # | Operação | O que faz | Entradas e opções documentadas |
|---|---|---|---|
| 1 | Cortar string (Cắt chuỗi) | Extrai um campo de cada linha a partir de um caractere separador e de uma posição escolhida. | Conteúdo; separador; posição (base 1). Modos adicionais: não documentado. |
| 2 | Inserir string (Chèn chuỗi) | Acrescenta um texto no início ou no fim de cada linha. | Conteúdo; texto a inserir; escolha início/fim. Rótulos dos campos: não documentado. |
| 3 | Juntar linhas (Ghép dòng) | Une a linha N de uma lista com a linha N de uma segunda lista, usando um texto de ligação informado. | Duas listas; texto de ligação. Recomenda-se que as duas listas tenham o mesmo número de linhas. |
| 4 | Filtrar duplicados (Lọc trùng) | Mantém só as linhas únicas, ou mostra só as linhas que estão repetidas. | Conteúdo; modo "únicas" ou "somente repetidas". |
| 5 | Cortar e juntar (Cắt và ghép) | Corta um campo de cada uma de duas listas e une os resultados correspondentes linha a linha. | Duas listas; seleção do campo a cortar. Mesmo aviso de número de linhas igual. Detalhe dos campos: não documentado. |
| 6 | Inverter campos (Đảo chuỗi) | Troca de lugar dois campos dentro de cada linha. | Conteúdo; as duas posições a trocar. Separador para esta ferramenta: não documentado explicitamente. |
| 7 | Localizar e substituir (Tìm và thay thế) | Localiza, filtra ou substitui conteúdo. | Conteúdo; termo de busca; texto de substituição; opção de ignorar maiúsculas/minúsculas (explicitamente citada). Suporte a regex: não documentado. |
| 8 | Filtrar conteúdo (Lọc nội dung) | Remove do conteúdo as linhas que constam em uma lista de exclusão. | Conteúdo; lista de exclusão. |
| 9 | Cortar / manter linhas (Cắt / giữ dòng) | Mantém ou remove as linhas que casam com várias palavras-chave. | Conteúdo; palavras-chave separadas por vírgula; escolha manter/remover. |

### Fluxo de uso
1. Escolher a ferramenta na barra de abas e colar os dados em Conteúdo.
2. Preencher separador, posição ou palavras-chave exigidos pela ferramenta.
3. Marcar remoção de duplicados ou ignorar maiúsculas/minúsculas, se necessário.
4. Processar, conferir o Resultado e copiar.

### Avisos da página
- Guardar o resultado copiado antes de limpar ou sair da página (não há persistência
  documentada).
- Testar o separador em uma amostra pequena antes de processar uma lista grande.
- Ferramentas de duas listas precisam de listas com número de linhas correspondente.

### Não documentado
- Se o processamento roda no navegador ou no servidor.
- Exigência de login, de extensão, de plano ou de créditos.
- Limite de linhas ou de tamanho.
- Comportamento com linhas vazias, linhas sem o separador, posição inexistente,
  espaços nas pontas, ou listas de tamanhos diferentes.
- Exemplos de entrada/saída.
- Exportação para arquivo (só "Copy" é mencionado).

---

## 2. Consultar UID (Tra cứu UID)

### Finalidade
Converte links do Facebook em UIDs numéricos para uso em outras tarefas.

### Tipos de link aceitos
- Link de usuário (perfil).
- Link de Página (Fanpage).
- Link de Grupo.
- "Outros objetos suportados": mencionados, mas não enumerados (não documentado quais).
- Formatos de URL de exemplo: a página diz que a caixa de entrada mostra exemplos, mas
  não os reproduz — não documentado.

### Entrada e configuração
- Campo "Lista de URLs" (Danh sách URL): uma URL por linha, cada linha um link completo.
- Opção "Filtrar dados duplicados" (Lọc trùng dữ liệu): ligada, cada URL repetida é
  processada uma única vez.
- Botão "Consultar" (Tra cứu).
- Limite de linhas por lote: não documentado.

### O que devolve
- Tabela de resultados (Kết quả): cada URL de entrada permanece associada ao UID
  encontrado.
- Resumo com três contadores: consultas com sucesso, erros e duplicados ignorados.
- Erro por linha: uma URL que falha recebe o próprio erro e não interrompe as demais.
- Ações sobre o resultado: Copy, Exportar TXT, Exportar CSV.
- Campos além do UID (nome, tipo do objeto etc.): não documentado.
- Textos de erro e rótulos de status: não documentado nesta página (ela remete ao guia
  "status de recurso e status de processamento").

### Avisos da página
- URLs privadas, encurtadas ou de objetos apagados podem não devolver UID.
- Reexecutar apenas as URLs que falharam, depois de conferir o formato e a permissão de
  acesso no Facebook.

### Não documentado
- Se exige login, extensão conectada, sessão do Facebook ou créditos.
- Como a resolução é feita (requisição pelo navegador do usuário ou pelo servidor).

---

## 2b. Video Downloader (lido a pedido; fora das seis seções obrigatórias)

- Fontes: Facebook, Instagram, TikTok e YouTube.
- Duas abas:
  - "Baixar vídeo" (Tải video): lista de links, um por linha → "Iniciar" (Bắt đầu) carrega
    as opções de download de cada vídeo → o usuário busca, pré-visualiza e escolhe a
    versão/qualidade → seleciona várias linhas e usa "Baixar em lote" (Tải hàng loạt).
  - "Baixar em lote" (Tải hàng loạt): um link de origem por busca — Perfil, Página ou
    Grupo do Facebook; perfil do Instagram; perfil do TikTok; canal, Shorts ou playlist
    do YouTube → "Search" lista os vídeos → seleção individual ou de todos os
    correspondentes → define "atraso mínimo (s)" e "atraso máximo (s)" → "Iniciar
    download" (Bắt đầu tải) → escolhe a pasta se o navegador pedir.
- Janela de progresso: Pausar (Tạm dừng), retomar, Parar download (Dừng tải). Pausar não
  cancela arquivos já concluídos; parar só impede os itens restantes.
- Resultado: contagem por vídeo, separada em Sucesso (Thành công) e Falha (Thất bại);
  itens não baixados por causa de uma parada são registrados à parte e não contam como
  falha. Nomes de arquivo repetidos recebem novo nome em vez de sobrescrever.
- Mensagens de erro citadas: falha ao baixar vídeo; falha ao baixar vídeo do TikTok.
  Causas listadas: link privado, apagado, restrito por região ou sem formato de vídeo
  válido.
- Requisito: a extensão precisa estar conectada para analisar e baixar fontes
  protegidas; o navegador pode pedir permissão de download/gravação em pasta.
- Aviso da página: baixar e usar conteúdo só quando houver direito para isso,
  respeitando direitos autorais e os termos da plataforma de origem.
- Não documentado: formatos/qualidades disponíveis, extração de áudio, limites de
  quantidade ou tamanho, valores padrão dos atrasos, login, créditos.

---

## 3. Google Sheets e canais de notificação

### 3.1 Sincronização com Google Sheets

**Onde fica:** Configurações (Cài đặt) → aba "Sincronização" (Đồng bộ) → chave "Google
Sheet".

**Como se conecta**
1. Ligar a chave Google Sheet.
2. Clicar em "Conectar Google" (Kết nối Google), fazer login e conceder as permissões na
   janela do Google (janela pop-up; se o navegador bloquear, liberar pop-ups do site e
   tentar de novo).
3. Voltar às Configurações e aguardar o status "Google conectado" (Đã kết nối Google).
- A conta Google é independente da conta usada para entrar no produto.
- Mecanismo exato (escopos OAuth pedidos, conta de serviço etc.): não documentado. O
  fluxo descrito — pop-up de login + concessão de permissões + criação de pasta e
  arquivos no Drive do usuário — é o que a página afirma; os escopos não são listados.

**O que sincroniza** — cinco chaves independentes:
- Contas de anúncio (Tài khoản quảng cáo)
- Contas BM (Tài khoản BM)
- Fanpage
- Pixel
- Group

Colunas/campos enviados por grupo: não documentado.

**Quando dispara**
- Só os grupos ligados são enviados, e só depois que uma atualização de dados
  correspondente termina. (Interpretação: parece atrelado ao "atualizar dados" da tela
  daquele tipo de recurso; a página não detalha.)
- Agendamento, botão de sincronizar manualmente, sincronização periódica: não
  documentado.
- Ao iniciar, o site mostra um aviso de processamento; ao terminar, mostra sucesso ou o
  motivo da falha.

**Destino no Drive**
- Pasta `EZTOOL` no Google Drive do usuário.
- Uma planilha por UID do Facebook, com nome no formato "Nome do Facebook - UID".
- Abas fixas: `ADS`, `BM`, `PAGE`, `PIXEL`, `GROUP`.

**Semântica**
- A sincronização reflete os dados que o site tem no momento. Se a tabela de origem
  está desatualizada ou a última carga falhou, deve-se atualizar os dados antes de
  conferir a planilha.
- Direção: a página só descreve envio do produto para o Google (a política de dados
  confirma que os dados de recursos escolhidos são enviados ao Google). Leitura de volta
  da planilha: não documentado.
- Sobrescrever vs. acrescentar linhas: não documentado.
- Limites de linhas/taxa: não documentado.

**Conexão expirada ou revogada**
- Status "Precisa reconectar" (Cần kết nối lại) → botão "Reconectar" (Kết nối lại) e nova
  confirmação no Google.
- "Desconectar" (Ngắt kết nối): interrompe sincronizações futuras, mas não apaga os
  arquivos já criados no Drive.

### 3.2 Canais de notificação

Canais documentados: **Email, Telegram e Zalo**. Discord, webhook genérico, Slack ou
outros: não documentado (não aparecem na página).

| Canal | Como se configura | Controles |
|---|---|---|
| Email | Ligar a chave "Receber notificações por Email" (Nhận thông báo qua Email). As mensagens vão para o email de login. O email da conta não é editável nas Configurações; para corrigir, é preciso pedir ao suporte. | Chave liga/desliga. Dica: conferir Spam/Promoções e filtros. |
| Telegram | Vínculo por comando, sem token de bot nem chat ID digitados pelo usuário: (1) com status "Não vinculado" (Chưa liên kết), ligar a chave; (2) o sistema gera um comando e abre o link do Telegram; (3) o usuário envia exatamente esse comando ao bot, mantendo a página de Configurações aberta; (4) o status passa a "Vinculado" (Đã liên kết); (5) surge uma chave para ligar/desligar as notificações. | O comando expira em pouco tempo (duração não documentada); se expirar, desligar e religar para gerar outro. Botão "Desvincular" (Hủy liên kết). |
| Zalo | (1) Ligar a chave quando não vinculado; (2) copiar o código gerado (começa com "LOGIN"); (3) usar "Abrir Zalo" (Mở Zalo), se disponível, e enviar o código inteiro à conta Zalo indicada; (4) aguardar "Vinculado"; (5) ligar/desligar pela chave do canal. | Código expira; gerar outro. Aviso: não enviar o código em grupos públicos nem em pedidos de suporte. |

**Quando dispara:** a página fala apenas em "atualizações importantes" para o email. A
lista de eventos que geram notificação, o conteúdo das mensagens, configuração por
módulo, botão de envio de teste e limites: **não documentado**.

**Quando o status não atualiza:** manter a página de Configurações aberta durante o
vínculo, checar a rede e confirmar
que o comando/código foi enviado corretamente. Persistindo, enviar ao suporte uma
captura do status do canal e o horário da tentativa, ocultando nome de usuário, ID e
dados sensíveis.

---

## 4. Configurações de conta e aparência

Página: "Aparência, conta e segurança". Quatro blocos.

### 4.1 Aparência (aba "Configurações gerais" / Cài đặt chung)
- Tema com três modos:
  - Sistema (Hệ thống): segue o claro/escuro do dispositivo.
  - Claro (Sáng): sempre fundo claro.
  - Escuro (Tối): sempre fundo escuro.
- Vale para todas as páginas do produto abertas; se uma aba não atualizar, trazê-la para
  a frente ou recarregar.
- Valor padrão: não documentado. Onde é guardado (local ou na conta): não documentado.
- Cores de destaque, densidade, layout: não documentado.
- Idioma: não aparece como configuração nesta página. A documentação em si tem
  alternância vietnamita/inglês no cabeçalho; idioma da aplicação como preferência do
  usuário: não documentado.

### 4.2 Informações do Facebook (Thông tin Facebook)
- Mostra a conta do Facebook em uso e o status da sessão atual.
- Valores sensíveis ficam ocultos por padrão; a página recomenda não revelar nem copiar
  a menos que seja para conferir no próprio dispositivo.
- Botão "Recarregar" (Tải lại): atualiza as informações da sessão atual do Facebook.
- Recomendação: não incluir dados de login/sessão em pedidos de suporte, capturas de
  tela ou ferramentas não confiáveis.

### 4.3 Informações da conta (aba "Conta" / Tài khoản)
- Editáveis: nome completo e telefone.
- Somente leitura: email de login.
- A licença do usuário é exibida neste bloco.
- Chave "Permitir login por licença" (Cho phép đăng nhập bằng license): define se o
  site aceita login automático vindo da extensão do navegador. A página recomenda
  desligar se o recurso não for usado. Valor padrão: não documentado.

### 4.4 Trocar senha (Đổi mật khẩu)
- Campos: senha atual, nova senha, confirmação da nova senha; salvar.
- Em caso de falha, ler a mensagem exibida antes de tentar de novo.
- Recomendação: não reutilizar senha do Facebook ou do email; nunca enviar senha, chave
  de licença ou dados de sessão ao suporte.

### Não documentado nesta página
2FA da conta do produto, outros métodos de login, lista de dispositivos/sessões da
conta do produto (há um guia separado de "gestão de sessões UID", não lido), chaves de
API, exclusão de conta.

---

## 5. Arquitetura: site, extensão e dados

### 5.1 Componentes (guia de visão geral)
- **Aplicação web:** concentra telas de gestão (Clone, contas ADS, Camp, Pixel, BM,
  Fanpage, Group), dados salvos, apps avulsos, EZHub e páginas de conta.
- **Extensão do navegador:** ponte entre a página do Facebook aberta e a aplicação web.
  Fornece o "contexto do navegador" para ler dados e executar ações.
- **EZHub:** coordena vários navegadores e delega acesso a funcionários (seção 6).
- Utilitários de barra lateral (Tiện ích) executam uma tarefa sobre as linhas
  selecionadas nas telas de Ads, Pixel, BM, Page ou Group; apps avulsos (Ứng dụng) têm
  tela e fluxo próprios.

### 5.2 Como site e extensão conversam
O que a documentação afirma:
- Conexão normal = o site recebe resposta da extensão correta e habilitada, e consegue
  enviar requisições ao navegador atual.
- Sem extensão detectada, o site redireciona para a página de instalação; com extensão
  detectada, deixa de redirecionar.
- A extensão responde com sua versão; se a versão que responde for menor que a exigida,
  o site pede atualização. A versão publicada fica na página `/update`.
- Ao abrir telas de Ads, BM ou Page, o site reconhece a conta do Facebook logada e
  carrega dados sob demanda (botão "Atualizar dados" / Làm mới dữ liệu).
- Segundo a política de dados: a extensão usa a sessão da conta selecionada para enviar
  requisições ao Facebook e devolve o resultado ao site. A parte de conexão/contexto
  pode rodar automaticamente quando uma página suportada do Facebook é aberta.
- Requisitos operacionais: estar logado no produto; ter exatamente uma cópia da
  extensão instalada e habilitada; estar logado na conta certa do Facebook no mesmo
  navegador; recarregar o site depois de instalar, atualizar ou trocar de conta do
  Facebook.
- Dados carregados podem ficar guardados para reabrir mais rápido; por isso podem estar
  desatualizados — conferir a hora da última atualização antes de ações importantes.

Não documentado: o mecanismo técnico (content script, mensagens externas, eventos de
janela etc.), formato das mensagens, autenticação entre site e extensão, versões
mínimas, lista de navegadores suportados (Chrome é implícito pela loja; Edge é citado
de passagem na página de permissões).

### 5.3 Instalação e versão
- Duas distribuições, mutuamente exclusivas: Chrome Web Store (preferida quando a página
  `/update` oferece o link) ou pacote ZIP carregado em modo desenvolvedor ("Load
  unpacked" na pasta que contém diretamente o `manifest.json`; a pasta precisa
  permanecer no lugar).
- Instalar as duas ao mesmo tempo pode fazer o site se conectar à cópia errada.
- Versão: lida no cartão/detalhe da extensão no gerenciador do navegador, ou no
  `manifest.json` da pasta carregada (ZIP). O usuário compara com a versão publicada em
  `/update`. Renomear o ZIP/pasta não muda a versão.
- Depois de atualizar: usar Reload/Update no gerenciador e, por último, recarregar a aba
  do site, para que uma conexão antiga não continue usando informação guardada.

### 5.4 Diagnóstico de conexão (tabela da documentação)

| Sintoma | Onde verificar |
|---|---|
| Site pede instalação | Extensão desabilitada, navegador errado ou página não recarregada |
| Site pede atualização | Versão que respondeu é menor que a exigida |
| Extensão detectada, mas sem dados do Facebook | Conta do Facebook, permissão de acesso a sites, status de login |
| Conexão intermitente | Várias cópias da extensão, várias janelas ou abas antigas do site |

Recomendação extra: trabalhar na janela com a conta certa do Facebook e fechar abas
antigas do site.

### 5.5 Permissões que a extensão pede (guia de permissões)

A documentação descreve grupos de permissão em linguagem de usuário, não os nomes da
API do navegador:

| Grupo | Finalidade declarada |
|---|---|
| Acesso a sites (Truy cập website) | Operar no site do produto e nas páginas suportadas do Facebook |
| Armazenamento local (Lưu trữ cục bộ) | Guardar configurações de conexão e o estado de que a extensão precisa |
| Abas abertas (Tab đang mở) | Identificar a aba correta do Facebook para uma ação |
| Downloads (Tải xuống) | Salvar faturas ou arquivos, quando o recurso suporta |

- A página afirma que a extensão atua apenas nas páginas do Facebook que o usuário
  solicita explicitamente.
- Falta de permissão costuma aparecer como "site abre, mas o recurso não carrega/falha".
- Os nomes das permissões variam um pouco entre Chrome e Edge.
- Revisão: abrir os detalhes da extensão no gerenciador do navegador, permitir os
  domínios pedidos e recarregar as abas do Facebook e do site.
- Janela anônima: a extensão não roda lá por padrão; exige ligar "Permitir no modo
  anônimo". Recomenda-se a janela principal para evitar mistura de sessões.
- Não documentado: nomes de permissão do manifesto (cookies, scripting, webRequest
  etc.), lista de domínios além do produto e do Facebook.

### 5.6 Dados lidos, guardados e enviados (política "dados do navegador e da extensão", vigência 08/07/2026)

**Lê**
- UID, nome e foto de perfil.
- Cookie de sessão e token de acesso do Facebook.
- Contexto da página e respostas do Facebook.
- Conforme o recurso usado: dados de contas de anúncio, campanhas, BM, Page, Group,
  Pixel, informações de anúncios e de pagamento, e conteúdo como posts, comentários,
  mensagens ou arquivos.

**Guarda localmente**
- Dados salvos podem ficar no armazenamento local da extensão, do site ou do
  "software" (termo da política).
- Se o usuário ativar login automático, a extensão processa UID, senha e chave 2FA/código
  fornecidos pelo usuário para preencher e enviar o formulário de login do Facebook; se
  ele escolher salvar a conta, esses dados podem permanecer no armazenamento local até
  serem apagados manualmente.
- Sem login automático, o usuário não precisa fornecer a senha do Facebook: usa-se a
  sessão já logada.

**Envia**
- Ao Facebook: requisições feitas com a sessão da conta selecionada.
- Ao servidor do produto: UID, informações de sessão e logs de serviço, para controle de
  acesso e operação. (A política não detalha o que "informações de sessão" abrange.)
- Via EZHub, se ativado: dados são retransmitidos ao dispositivo ou conta autorizados;
  a política diz que cookie e token reais ficam no dispositivo de origem e são
  mascarados nos dados de autenticação retransmitidos.
- Ao Google, se a sincronização com Sheets estiver ligada: os dados de recursos que o
  usuário escolheu.
- Outros destinatários: remetidos à Política de Privacidade (não lida).

**Controles do usuário**
- Habilitar, desabilitar ou remover a extensão pelo navegador.
- Desabilitar/remover **não** apaga dados do site ou do software, não encerra a sessão
  do Facebook, não remove fontes do EZHub e não apaga arquivos no Google Drive; cada um
  exige a função própria de apagar/desconectar/revogar, ou pedido ao suporte.

**Não documentado nesta política**
Prazos de retenção, medidas de segurança específicas (criptografia em repouso etc.),
processo de exclusão no servidor, lista do que não é coletado.

### 5.7 Nota do pesquisador (não é conteúdo da documentação)
O modelo documentado depende de a extensão ler cookie de sessão e token de acesso do
Facebook e fazer requisições em nome da sessão logada, além de, opcionalmente, guardar
senha e segredo 2FA do Facebook localmente. Isso é uma decisão de arquitetura com peso
de segurança e de conformidade com os termos da Meta; a alternativa oficial é
OAuth + Marketing API. Vale decidir isso explicitamente antes de espelhar esta parte.

---

## 6. EZHub

### O que é
Recurso que permite ao dono de uma conta do produto gerenciar, em uma tela única,
contas do Facebook que estão abertas em vários navegadores diferentes, e limitar o que
cada funcionário pode usar.

### Papéis
- **Dono da conta (Chủ tài khoản):** conecta navegadores, abre contas, desconecta,
  apaga sessões e gerencia funcionários.
- **Funcionário (Nhân viên):** abre as contas atribuídas e usa dados, colunas e
  utilitários dentro do escopo concedido.

### Escopo
- Telas cobertas: ADS, PIXEL, BM e PAGE.
- Fora do EZHub: GROUP (a visão geral do produto também exclui Camp).
- Permissões de funcionário são atribuídas por UID, tipo de dado, coluna e utilitário.

### Dependência central
Toda ação no Facebook exige que o **navegador de origem** — o que detém a conta — esteja
Online. Se ele fechar ou perder a rede, a conta fica Offline e não pode ser aberta pelo
EZHub. (Coerente com a política: cookie e token reais ficam no dispositivo de origem.)

### Fluxo
1. Conectar cada navegador que detém contas do Facebook a gerenciar.
2. Confirmar que a conta aparece na "Lista de conexões" (Danh sách kết nối) como Online.
3. Abrir a conta e escolher ADS, PIXEL, BM ou PAGE.
4. Havendo funcionários, criar as contas deles e atribuir os UIDs e o escopo de recursos.
5. Acompanhar o status do navegador de origem durante a sessão de trabalho.

### Estados a distinguir
| Estado | Significado |
|---|---|
| Online / Offline | Se o navegador de origem ainda está conectado ao EZHub |
| LIVE, NEW, DIE, CP (coluna Status) | Situação da conta do Facebook |
| "Sessão não existe" (Phiên không tồn tại) | O UID não está mais na lista de sessões salvas do EZHub |
| "Conexão com o Facebook perdida" (Mất kết nối Facebook) | A sessão existe, mas o navegador de origem está offline |

### Avisos da página
- Não compartilhar senhas, dados de login ou capturas com informação privada ao pedir
  suporte.
- Antes de apagar sessão, trocar senha de funcionário ou rodar utilitários em lote,
  conferir o UID exato e ler o texto de confirmação.

### Não documentado na visão geral
Preço/plano, limites de navegadores ou funcionários, protocolo de retransmissão, e os
passos detalhados de conexão, gestão de sessões e permissões (estão nas subpáginas
`connect-browser`, `manage-accounts`, `manage-employees`, `troubleshooting`, que não
faziam parte desta leitura).
