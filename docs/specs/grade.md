# AdsPilot — Especificação funcional: grade de dados e execução de utilitários

Fonte: documentação pública do eztool.vn (seções "Bảng dữ liệu" / grades de dados e "Chạy thao tác" / execução de ações), lida em 2026-12-08. O comportamento abaixo está descrito com palavras próprias; os rótulos originais em vietnamita aparecem entre parênteses só como referência de qual controle é qual. Onde a documentação não diz, está escrito **não documentado** — nesses pontos o AdsPilot precisa de decisão própria, não de suposição.

Páginas lidas (todas sob `https://eztool.vn/vi/guides/`): `resource-manager-layout`, `resource-refresh-sync`, `resource-processing-status`, `grid-search-filter`, `grid-sort`, `grid-columns`, `grid-selection-range`, `target-scope`, `list-input-distribution`, `grid-copy`, `grid-export`, `grid-row-results`, `resource-model-relations`, `sidebar-manage`, `sidebar-configure`, `sidebar-run`, `sidebar-results-rerun`. Complementares: `troubleshoot-utility-run`, `troubleshoot-export`, `troubleshoot-empty-data`. Nenhuma deu 404.

Limite da fonte: as páginas foram lidas por um extrator que devolve paráfrase, não o HTML. Capturas de tela, ícones e detalhes puramente visuais (cores exatas, posições em pixels) não foram observados.

Convenção: cada requisito tem um ID (`GR-` grade, `EX-` execução) e foi escrito para ser verificável por teste.

---

## 1. Anatomia da tela de gerenciamento

Um único layout é compartilhado por todas as telas de recurso: Contas de anúncio (Ads/TKQC), Pixel, BM, Página e Grupo. A regra de desenho central é separar **áreas que só mudam a visualização** (busca, filtro, ordenação, colunas, recolher painel) de **áreas que agem sobre os dados** (botão Iniciar, utilitários, exclusão de linhas, recarga).

```
+--------------------------------------------------------------------------+
| Barra de ferramentas: busca | filtros | [Limpar filtros] | atualizar     |
|   dados | personalizar colunas | exportar tabela | [Iniciar / Parar]     |
+--------------------------------------------------------------------------+
| Faixa de dados salvos: "atualizado em ..."   [Recarregar]  [x fechar]    |
+----------------------------------------------------+---------------------+
| Grade de ativos                                    | Painel lateral de   |
| [ ] | Nº | ID | Nome | Status | ... | Progresso    | utilitários         |
| (checkbox e Nº sempre fixos à esquerda)            | (cartões com chave  |
|                                                    |  liga/desliga)      |
+----------------------------------------------------+---------------------+
| Rodapé / barra de contadores:  Total | Selecionadas | Intervalo          |
+--------------------------------------------------------------------------+
```

### 1.1 Barra de ferramentas (acima da grade)
- Campo de busca rápida.
- Filtros gerais (variam por tela: status, pasta, ID, período).
- Botão vermelho "Limpar filtros" (`Xoá lọc`), visível só quando há filtro ativo.
- Atualizar dados (`Làm mới dữ liệu`).
- Personalizar colunas (`Tùy chỉnh cột`).
- Exportar a tabela inteira (`Export toàn bộ bảng`).
- Botão principal Iniciar (`Bắt đầu`), que vira Parar (`Dừng lại`) e depois "Parando..." (`Đang dừng...`) durante uma execução.
- Ordem/posição exata dos controles na barra: não documentado.

### 1.2 Faixa de dados salvos (entre a barra e a grade)
- Avisa que o que está na tela pode vir de uma carga anterior e mostra a hora da última atualização.
- Tem um botão Recarregar (`Tải lại`) que de fato busca dados novos, e um botão de fechar que apenas oculta a faixa.

### 1.3 Grade de ativos
- Uma linha = um ativo (conta de anúncio, Pixel, BM, Página ou Grupo, conforme a tela).
- Colunas variam por tela: ID, nome, status, permissões, relações (dono, parceiro, usuários).
- Primeira coluna: checkbox de seleção. Segunda: número de ordem (`STT`). As duas ficam sempre fixas à esquerda.
- Coluna de progresso com status de processamento por linha e um ícone que abre o log da linha.
- A grade é paginada (a documentação fala em "outras páginas"); tamanho de página e controles de paginação: não documentado.
- Menu de contexto (botão direito) com: Copiar, Selecionar intervalo destacado, Desmarcar, Excluir linhas, Exportar dados. (Onde fica o comando "recarregar informações" das linhas selecionadas: não documentado.)

### 1.4 Painel lateral de utilitários (à direita)
- Lista os utilitários que podem rodar sobre a grade da tela aberta, um cartão por utilitário.
- No topo: busca de utilitário (`Tìm tính năng...`), botão de ocultar/exibir utilitários, ícone de configuração geral do painel.
- Cada cartão: alça de arrastar no topo, chave liga/desliga, ícone de engrenagem (configuração), ícone de informação (abre o guia daquele utilitário), borda vermelha quando a configuração é inválida.
- Seta na borda do painel para recolher/reabrir; borda esquerda arrastável para mudar a largura.

### 1.5 Rodapé (barra de contadores)
| Contador | Significado |
|---|---|
| Total (`Tổng`) | linhas restantes depois de busca e filtros |
| Selecionadas (`Chọn`) | linhas marcadas por checkbox — o alvo real de qualquer ação |
| Intervalo (`Vùng`) | número de linhas distintas cobertas pelo intervalo de células destacado; serve para leitura/cópia |

Outros elementos de rodapé (paginação, etc.): não documentado.

---

## 2. Requisitos da grade

### 2.1 Dados salvos, escopo de carga e atualização
- **GR-01** A grade abre com dados salvos de uma carga anterior e exibe a faixa com a hora da última atualização.
- **GR-02** Fechar a faixa só a oculta; não dispara carga. Só Recarregar (faixa) ou Atualizar dados (barra) buscam dados novos.
- **GR-03** Recarregar a página do navegador não substitui a busca de dados novos.
- **GR-04** Três situações de dado devem ser distinguíveis: dado salvo (consulta rápida), dado novo (confiável para status, permissão, saldo, limite) e dado antigo após erro de carga (apenas referência até uma carga concluir).
- **GR-05** Ao atualizar, algumas telas abrem uma caixa de configuração do escopo de carga: grupos de informação, lista de IDs e limites. O que não entra no escopo não é carregado.
- **GR-06** Busca e filtros nunca carregam mais ativos; só restringem as linhas já carregadas.
- **GR-07** Duas recargas distintas: "recarregar ativos" (`Tải lại tài sản`), para quando faltam linhas; e "recarregar informações" (`Tải lại thông tin`), para quando a linha existe mas colunas de detalhe estão vazias ou velhas. A segunda atua sobre as linhas selecionadas e permite escolher o grupo de campos.
- **GR-08** A fonte orienta a não iniciar várias atualizações ao mesmo tempo. Se a interface bloqueia a segunda: não documentado (recomendação própria: bloquear).
- **GR-09** Ao terminar uma carga, a hora de atualização e o Total são atualizados. Em caso de erro, um status de erro fica legível antes de tentar de novo.
- **GR-10** Categorias de erro de carga citadas: conexão/extensão, login (inclui checkpoint), permissão no ativo, erro temporário ou limite de taxa.
- Indicador visual de "carregando" e barra de progresso da carga: não documentado.

### 2.2 Busca
- **GR-11** Campo de busca na barra aceita ID, nome ou texto, e filtra apenas linhas já carregadas.
- **GR-12** O contador Total reflete as linhas restantes depois da busca.
- Quais colunas a busca cobre, se é parcial, sensibilidade a maiúsculas, debounce, busca por várias IDs coladas: não documentado.

### 2.3 Filtros
- **GR-13** Filtros gerais na barra, com tipos que dependem da tela: status, pasta, ID, período.
- **GR-14** Filtro por coluna, acessível no cabeçalho da coluna, para conferir um campo específico (ex.: status da conta, BM dono da Página).
- **GR-15** Vários filtros valem ao mesmo tempo, combinados (todos precisam ser satisfeitos).
- **GR-16** No filtro de ID e no filtro por condição, clicar em Filtrar (`Lọc`) aplica e fecha o menu de filtro aberto.
- **GR-17** O botão vermelho Limpar filtros só aparece com pelo menos um filtro ativo; ao clicar, limpa o texto da busca, os filtros gerais, o intervalo de datas e todos os filtros de coluna, e **mantém a ordenação**.
- **GR-18** Filtrar por status de processamento é possível (usado para isolar `ERROR`, `TIMEOUT`, `STOPPED`).
- Operadores disponíveis (contém, igual, maior que...), atalhos de teclado, filtros salvos: não documentado.

### 2.4 Efeito de busca/filtro sobre a seleção
- **GR-19** Uma linha marcada só continua marcada enquanto satisfaz todos os filtros ativos.
- **GR-20** Ao mudar filtro, mudar busca ou quando um dado de qualquer coluna é atualizado, as linhas que deixam de casar são desmarcadas automaticamente e o contador Selecionadas é atualizado.
- **GR-21** Afrouxar ou limpar filtros **não** remarca as linhas que foram desmarcadas.
- **GR-22** Trocar de página, rolar e ordenar preservam a seleção das linhas que continuam casando.
- **Inconsistência na fonte (decisão necessária):** a página de layout e as de exportação dizem que linhas selecionadas podem ficar ocultas por filtro e ainda assim contam no escopo/arquivo; as páginas de busca/filtro e de seleção dizem que linhas fora do filtro são desmarcadas automaticamente. As duas regras não podem valer juntas. Recomendação para o AdsPilot: adotar GR-19 a GR-21 (mais seguro: o que não se vê não recebe ação) e tratar o outro texto como resquício de versão antiga.

### 2.5 Ordenação
- **GR-23** Clique no cabeçalho alterna em ciclo: crescente, decrescente, sem ordenação.
- **GR-24** Clicar no cabeçalho de outra coluna transfere a ordenação para ela (uma coluna de ordenação por vez; ordenação por várias colunas: não documentado).
- **GR-25** Um ícone no cabeçalho indica a coluna ativa e a direção; sem ícone = ordem padrão.
- **GR-26** A comparação depende do tipo de dado da coluna (ID, nome, status). IDs longos não devem ser tratados como números estatísticos.
- **GR-27** Ordenar muda só a ordem de exibição: não altera dados nem seleção.
- **GR-28** Voltar à ordem padrão: clicar até o ícone sumir, ou usar o comando de restaurar configuração da tabela, quando a tela oferecer.
- **GR-29** A exportação segue a ordem exibida (tabela inteira e selecionadas).

### 2.6 Coluna de número de ordem (Nº / `STT`)
- **GR-30** Fica logo após o checkbox, sempre fixa à esquerda.
- **GR-31** Numera a partir de 1, consecutivamente, conforme a ordem exibida; muda após ordenar ou filtrar. Não é identificador do registro.
- **GR-32** É coluna de sistema: não pode ser ocultada, movida, filtrada nem ordenada.
- **GR-33** Sua largura se ajusta ao total de linhas e não encolhe quando se filtra.

### 2.7 Colunas: fixar, ocultar, reordenar, redimensionar
- **GR-34** Ferramentas de coluna acessíveis por dois caminhos: menu no cabeçalho da coluna e botão Personalizar colunas na barra. Os comandos disponíveis variam por coluna.
- **GR-35** Coluna fixada permanece à esquerda durante a rolagem horizontal. Fixações típicas: ID, nome, status. Limite de colunas fixadas: não documentado (só há o alerta de que fixar demais encolhe a área rolável).
- **GR-36** Ocultar coluna muda só a exibição; nenhum dado é apagado.
- **GR-37** O painel Personalizar colunas tem duas listas, "colunas ocultas" (`Cột ẩn`) e "colunas visíveis" (`Cột hiển thị`); arrastar itens entre elas oculta/exibe, e arrastar dentro da lista muda a ordem.
- **GR-38** Largura: arrastar a borda do cabeçalho na própria grade.
- **GR-39** "Restaurar padrão" (`Khôi phục mặc định`) no painel devolve o layout original de colunas.
- **GR-40** Colunas ocultas não entram na exportação geral.
- Persistência do layout de colunas (por conta, por navegador, por tela): não documentado para colunas (é documentado apenas para o painel lateral).

### 2.8 Seleção de linha
- **GR-41** O checkbox no início da linha coloca o ativo no escopo de ação. Só checkbox define o alvo.
- **GR-42** O checkbox do cabeçalho seleciona **todas as linhas que casam com o filtro atual, inclusive as de outras páginas**.
- **GR-43** O contador Selecionadas é a referência final antes de rodar utilitário ou exportar selecionadas.
- **GR-44** Depois de atualizar dados, a seleção deve ser conferida de novo: linhas podem ter sido adicionadas, removidas ou reconstruídas.
- **GR-45** Ao clicar Iniciar, a execução captura a lista selecionada naquele instante; mudanças posteriores de filtro ou de dados não afetam a execução em curso.
- **GR-46** Comandos do menu de contexto não valem só para a linha clicada: valem para a seleção. O rótulo da ação e o contador Selecionadas devem deixar isso claro antes da confirmação.
- Seleção com Shift+clique, Ctrl+clique, atalhos de teclado: não documentado.

### 2.9 Seleção de intervalo de células
- **GR-47** Arrastar o mouse sobre várias células cria um intervalo destacado, independente da seleção por checkbox.
- **GR-48** O contador Intervalo mostra quantas linhas distintas o intervalo cobre.
- **GR-49** O intervalo sozinho nunca é alvo de utilitário.
- **GR-50** Menu de contexto → "Selecionar intervalo destacado" (`Chọn vùng bôi đen`) marca os checkboxes das linhas do intervalo, **somando** à seleção existente.
- **GR-51** Menu de contexto → Desmarcar (`Bỏ chọn`) oferece: desmarcar todos os checkboxes, ou desmarcar só as linhas que cruzam o intervalo destacado (as marcadas fora do intervalo permanecem).

### 2.10 Excluir linhas
- **GR-52** Menu de contexto → Excluir linhas (`Xóa dòng`) oferece três alvos: linhas marcadas, linhas do intervalo destacado, ou todas as linhas exibidas.
- **GR-53** Com filtro ou busca ativos, "excluir todas" (`Xóa tất cả`) remove só as linhas exibidas; as ocultas pelo filtro ficam.
- **GR-54** Há caixa de confirmação que mostra a quantidade de linhas; a exclusão não pode ser desfeita.
- Se a exclusão remove só da lista local ou também algo no Facebook: não documentado (o contexto indica remoção da lista salva).

### 2.11 Cópia
- **GR-55** Copiar conteúdo de coluna: menu do cabeçalho → "Copiar conteúdo" (`Copy nội dung`). Copia os valores brutos da coluna para as linhas que restam após o filtro; a seleção por checkbox **não** restringe.
- **GR-56** Copiar intervalo: selecionar células e usar Ctrl+C (Windows) ou Command+C (macOS). Ao colar em planilha, cada linha da grade vira uma linha e as colunas mantêm a ordem do intervalo. (Formato implícito: tabulado; separador exato não documentado.)
- **GR-57** Menu de contexto → Copiar (`Copy`) → escolher o tipo de dado. "Copiar ID" existe sempre; as grades de conta de anúncio, BM e Página têm opções próprias adicionais.
- **GR-58** Listas compostas (administradores, contas de anúncio, parceiros) são copiadas como `ID | Nome`, um item por linha.
- **GR-59** A cópia pelo menu de contexto lê apenas as linhas marcadas que ainda casam com o filtro atual.
- **GR-60** Opção de cópia sem dado correspondente fica desabilitada.
- **GR-61** Copiar não atualiza dados. Coluna oculta, campo ainda não carregado ou filtro ativo explicam dado faltando na cópia.
- Lista completa das opções de cópia por tela; feedback visual (toast) após copiar: não documentado.

### 2.12 Exportação
- **GR-62** Dois escopos distintos:
  - Tabela inteira: botão na barra de ferramentas. Linhas = as que restam após busca e filtros, na ordem exibida.
  - Selecionadas: menu de contexto → "Exportar dados" (`Xuất dữ liệu`). Linhas = as marcadas por checkbox, na ordem atual da tabela.
- **GR-63** Em ambos, só as colunas visíveis entram no arquivo.
- **GR-64** Formatos: Excel e CSV, escolhidos após acionar a exportação. Excel é indicado para conferência direta; CSV para outro sistema ou script.
- **GR-65** Algumas tabelas só suportam CSV; nesse caso o app mostra uma mensagem específica.
- **GR-66** Estados de erro/aviso: tabela sem linhas; seleção vazia na exportação de selecionadas (mensagem de "nada selecionado"); exportador ainda não pronto (aviso pedindo recarregar a página); download bloqueado pelo navegador.
- **GR-67** A fonte orienta a não clicar repetidamente em exportar enquanto um arquivo grande é gerado. Indicador de progresso ou bloqueio do botão: não documentado (recomendação própria: desabilitar o botão durante a geração).
- **GR-68** IDs longos do Facebook devem sobreviver como texto: a fonte alerta que planilhas convertem para notação científica ou perdem dígitos ao abrir CSV direto. (No AdsPilot: gravar IDs como texto no Excel; como o CSV é tratado na origem: não documentado.)
- Nome do arquivo, codificação, separador do CSV, extensão exata do Excel, limite de linhas: não documentado.

### 2.13 Status do ativo x status de processamento
- **GR-69** São coisas separadas. Status do ativo (colunas de negócio: ativo, restrito, sem permissão, estado especial) vem da última carga e pode estar velho. Status de processamento é o resultado da operação rodada no app.
- **GR-70** Estados de processamento por linha:

| Estado | Significado |
|---|---|
| `QUEUED` | na fila, ainda não começou |
| `RUNNING` | um utilitário está processando a linha |
| `RETRY` | o sistema prepara nova tentativa |
| `SUCCESS` | um passo ou utilitário acabou de retornar resultado válido |
| `FINISHED` | a linha terminou; cor e log dizem se houve erro |
| `ERROR` | falhou; ler o log da linha |
| `TIMEOUT` | o utilitário passou do tempo de espera configurado |
| `STOPPED` | interrompida pelo usuário ou por condição de parada, antes ou durante o processamento |

- **GR-71** Fluxo normal: `QUEUED` → `RUNNING` → `FINISHED`; no caminho podem aparecer `SUCCESS`, `RETRY`, `ERROR`, `TIMEOUT`, `STOPPED`.
- **GR-72** `FINISHED` não garante sucesso total: numa cadeia de utilitários, um anterior pode ter falhado. `FINISHED` com cor de erro exige leitura do log.
- **GR-73** "Sucesso" significa que a requisição retornou resultado válido; não significa que todas as colunas da grade se atualizam sozinhas. Para confirmar o estado final, recarregar o grupo de informação correspondente.
- **GR-74** O resultado final não desfaz o que passos anteriores bem-sucedidos já criaram.
- Estado "pausado": citado apenas no aviso de navegação; sem definição. Cores exatas por estado: não documentado.

### 2.14 Resultado e erro por linha
- **GR-75** A coluna de progresso guarda status e mensagem próprios de cada linha.
- **GR-76** Um ícone de log na coluna de progresso abre o histórico da linha em ordem cronológica.
- **GR-77** O log mostra, por entrada: nome do utilitário que gerou a mensagem, passo em execução, mensagem devolvida pelo Facebook ou pelo app, horário, e o resultado final da linha.
- **GR-78** Com vários utilitários, as entradas aparecem na ordem de execução.
- **GR-79** Valores atribuídos por distribuição de lista (ex.: nome novo) aparecem no resultado da linha.
- **GR-80** Toast de resumo ao fim de uma ação em lote, no formato `Nome da ação: ESTADO quantidade`, listando só estados com contagem maior que zero, com erros por último (exemplo da fonte, traduzido: "Entrar em Grupo: SUCESSO 2 · PARADO 1 · ERRO 1"). Nome da ação e rótulos seguem o idioma da interface; a verificação de vivo/morto mantém `LIVE` e `DIE` em qualquer idioma.
- **GR-81** Se nada foi processado, o toast diz isso explicitamente. Ignorados, parados e não confirmados são contados à parte quando existem.
- **GR-82** Como filtros podem esconder linhas, o resumo confiável exige filtrar por status de processamento ou limpar filtros.
- Formato do painel de log (modal, popover, gaveta): não documentado.

### 2.15 Estados vazios
- **GR-83** Tabela aparentemente vazia com dado existente: causas previstas são busca preenchida, filtro geral ou filtro de coluna ativos. O Total no rodapé e o botão Limpar filtros são os meios de diagnóstico.
- **GR-84** Ativo ausente não significa excluído: pode ser escopo de carga estreito ou perda de acesso da conta atual.
- Texto/ilustração do estado vazio: não documentado.

---

## 3. Execução de um utilitário

### 3.1 Modelo
- **EX-01** O app age com a conta do Facebook logada no navegador; ela determina quais ativos são visíveis e acionáveis. Aparecer na grade não implica acesso total.
- **EX-02** Depois de trocar de conta do Facebook, os dados da tela aberta precisam ser recarregados para não reutilizar a lista anterior.
- **EX-03** Um utilitário recebe as linhas selecionadas e executa sua função sobre cada uma. Cada linha é processada de forma independente.
- **EX-04** Quatro coisas definem uma execução: conta do Facebook, linhas selecionadas, utilitários ligados (e sua ordem), configuração de cada utilitário.

### 3.2 Gerenciar o painel de utilitários
- **EX-05** O painel só mostra utilitários compatíveis com a tela aberta (Ads, Pixel, BM, Página, Grupo).
- **EX-06** Visibilidade, estado ligado/desligado e ordem dos utilitários são salvos automaticamente na conta do usuário, separadamente por tipo de ativo, e restaurados em outro dispositivo. Sem login no app, ficam só no navegador atual.
- **EX-07** Recolher (seta na borda) ou redimensionar (arrastar a borda esquerda) só mudam o layout: não alteram utilitários ligados nem interrompem execução em curso.
- **EX-08** Em tela estreita o painel pode não aparecer no layout normal. No celular há "Personalizar utilitários" (`Tùy chỉnh tiện ích`) ao lado do título "Lista de utilitários", que abre uma página com todos os utilitários do tipo de ativo (inclusive ocultos), com botão Voltar; alterações salvam sozinhas.
- **EX-09** A busca de utilitário (por nome ou descrição) só filtra a lista; não oculta nem liga/desliga nada.
- **EX-10** Com termo de busca ativo, arrastar para reordenar fica bloqueado.
- **EX-11** Ocultar/exibir (desktop): botão no topo do painel abre a lista com uma chave por utilitário, mais "Ligar todos" (`Bật tất cả`), "Desligar todos" (`Tắt tất cả`) e "Concluir" (`Hoàn tất`).
- **EX-12** Ocultar um utilitário remove o cartão do painel **e o desliga**. Ao reexibir, ele volta desligado; é preciso ligar a chave do cartão.
  - Atenção: a página de solução de problemas diz que um utilitário oculto pode continuar ligado, o que contradiz EX-12. Recomendação: seguir EX-12.
- **EX-13** Reordenar: arrastar o cartão pela alça no topo. Com vários ligados, rodam de cima para baixo, **para cada linha**. A ordem importa quando um utilitário usa dado alterado pelo anterior.

### 3.3 Configurar
- **EX-14** A engrenagem do cartão abre a configuração do utilitário: alguns expandem os campos abaixo do cartão, outros abrem um diálogo. Quando há botão "Salvar configuração" (`Lưu cấu hình`), ele confirma.
- **EX-15** O ícone de informação abre o guia do utilitário.
- **EX-16** Borda vermelha no cartão = configuração inválida, com os campos errados sinalizados.
- **EX-17** Antes de iniciar, todos os utilitários ligados são revalidados; um único com configuração faltando bloqueia a execução inteira.
- **EX-18** Configuração geral do painel (ícone no topo, `Cấu hình sidebar module`):

| Opção | Efeito |
|---|---|
| Manter padrões do fluxo (`Giữ cài đặt luồng chạy mặc định`) | chave; ligada, usa valores padrão e trava os campos abaixo |
| Delay | intervalo em milissegundos entre dois utilitários ou antes de uma nova tentativa |
| Retry | quantas vezes repetir um utilitário depois da primeira falha |
| Timeout | tempo máximo em milissegundos de um utilitário em uma linha |
| Parar tudo em caso de erro (`Dừng toàn bộ tiến trình khi lỗi`) | após detectar erro, não aceita novas linhas nem novos utilitários |

- Valores padrão, mínimos e máximos de Delay/Retry/Timeout: não documentado. Número de threads (linhas em paralelo) existe como conceito ("conforme o número de threads atual"), mas onde se configura e o valor padrão: não documentado.

### 3.4 Escopo dentro de cada ativo: Todos / Por ID / Por nome
Aplica-se a utilitários que mexem em usuários, parceiros, permissões e ativos vinculados (ex.: remover administrador, remover parceiro). O escopo define **quais objetos dentro de cada linha selecionada** serão processados.
- **EX-19** Todos (`Tất cả`): aplica a todo objeto que casa. É o escopo mais amplo; objetos protegidos ou inelegíveis podem ser pulados.
- **EX-20** Por ID (`Theo ID`): um ID por linha de texto. Alguns utilitários aceitam `ID | Nome`, mas só o ID inicial identifica o objeto. Linhas malformadas, duplicadas ou inexistentes são puladas ou geram erro, conforme o utilitário.
- **EX-21** Por nome (`Theo tên`): palavra-chave; a correspondência costuma ser parcial e sem diferenciar maiúsculas. Palavra curta pode casar mais do que o pretendido.
- **EX-22** Lista de exceções (`Bỏ qua`), em alguns utilitários: IDs ou nomes protegidos. A exceção é aplicada **depois** de localizar os alvos.
- **EX-23** Quando a tela suportar, os objetos casados devem poder ser conferidos após a lista carregar e antes de iniciar.

### 3.5 Entrada de lista multi-linha e distribuição
Usada por utilitários que atribuem um valor diferente a cada ativo (ex.: renomear conta, BM, usuário, Página).
- **EX-24** Cada linha de texto é uma unidade de dado (nome, ID ou conjunto de campos). Linhas em branco costumam ser ignoradas.
- **EX-25** Linha com vários campos mantém a ordem e o separador indicados na tela; o formato exato é de cada utilitário.
- **EX-26** A quantidade de linhas válidas deve ser conferível antes de rodar (contador visível: não documentado).
- **EX-27** Modos de distribuição (nem todo utilitário oferece os quatro):

| Modo | Regra |
|---|---|
| Em sequência (`Lần lượt`) | atribui de cima para baixo, seguindo a ordem dos ativos na fila |
| Aleatório (`Ngẫu nhiên`) | embaralha a lista e usa cada linha uma vez dentro do ciclo atual |
| Voltar ao início (`Quay lại từ đầu`) | reutiliza a lista quando há mais ativos do que linhas |
| Pular (`Bỏ qua`) | ativo sem linha correspondente não é processado |

  Leitura: os dois primeiros definem **a ordem** de consumo; os dois últimos definem **o que fazer quando a lista acaba**. A fonte os apresenta numa única tabela e manda escolher "o modo de distribuição e o tratamento de fim de lista", sem dizer se são dois controles separados — não documentado.
- **EX-28** Sufixo opcional no valor final existe em alguns utilitários (regra de formação: não documentado).
- **EX-29** O valor atribuído aparece no resultado da linha. Ativos pulados por falta de dado só precisam rodar de novo se mais dados forem acrescentados.
- A "ordem dos ativos na fila" (ordem de exibição ou de seleção): não documentado.

### 3.6 Preparar e iniciar
- **EX-30** Iniciar age sobre a seleção por checkbox; ignora a última linha clicada e o intervalo destacado.
- **EX-31** Pré-condições verificadas ao clicar Iniciar; qualquer uma bloqueia, com aviso flutuante:
  1. há carga de dados em andamento;
  2. conta do Facebook não identificada / não logada;
  3. nenhuma linha selecionada;
  4. nenhum utilitário ligado;
  5. algum utilitário ligado com configuração inválida;
  6. o plano atual bloqueia o recurso.
- **EX-32** Com dois ou mais utilitários ligados, o app pede confirmação da lista de utilitários antes de rodar.
- **EX-33** Aceita a execução, as linhas passam a `QUEUED` e são processadas conforme o número de threads.
- **EX-34** A execução usa a seleção capturada no clique (ver GR-45).

### 3.7 Resumo de impacto antes de confirmar
**Não documentado como tela própria.** O que a fonte documenta: (a) a confirmação da lista de utilitários quando há dois ou mais ligados (EX-32); (b) o contador Selecionadas como referência final; (c) a conferência dos objetos casados no escopo Por nome, quando a tela suporta (EX-23); (d) a orientação de verificar tipo de objeto, ID, nome e total de itens afetados antes de confirmar, sobretudo em remoção de permissão ou relação (um alvo errado pode exigir novo convite). Conteúdo exato do diálogo de confirmação: não documentado. Se o AdsPilot quiser um resumo de impacto (N linhas × utilitários em ordem × escopo × modo de distribuição, com alerta quando linhas ≠ itens da lista), é desenho próprio, coerente com esses quatro pontos.

### 3.8 Acompanhar
- **EX-35** Durante a execução, cada linha mostra seu estado na coluna de progresso (tabela em GR-70) e acumula log.
- **EX-36** As contagens gerais são só um resumo rápido; a causa de cada falha está no log da linha.
- **EX-37** Durante uma execução ativa ou pausada, clicar em um link para sair da tela mostra aviso com dois botões: Ficar (`Ở lại`) e Sair da página (`Rời trang`). O mesmo vale para apps avulsos e para fechar a janela do utilitário pela barra. Fechar ou recarregar a aba aciona a confirmação nativa do navegador.
- **EX-38** A fonte desaconselha trocar a conta do Facebook, recarregar ou fechar a aba durante a execução. O que acontece com a execução nesses casos (perda, retomada): não documentado.
- Barra de progresso global, contador "X de Y", tempo estimado, pausa/retomada: não documentado.

### 3.9 Parar
- **EX-39** Iniciada a execução, o botão principal vira Parar; ao clicar, vira "Parando...".
- **EX-40** Parar é gracioso: termina a parte em andamento e não aceita trabalho novo. `STOPPED` é o estado de linha interrompida antes ou durante o processamento (que as linhas ainda na fila recebem esse estado é leitura da definição, não afirmação literal da fonte).
- **EX-41** Parar não desfaz linhas já concluídas; requisições já enviadas ao Facebook podem completar mesmo assim.
- **EX-42** Quando tudo cessa, o botão volta a Iniciar.
- **EX-43** Parada automática: com "Parar tudo em caso de erro" ligado, o primeiro erro detectado impede novas linhas e novos utilitários.

### 3.10 Rodar de novo só as que falharam
**Não há botão dedicado de "repetir falhas" documentado.** O fluxo é manual, com os controles da grade:
1. Esperar o botão voltar a Iniciar.
2. Filtrar a coluna de progresso por `ERROR`, `TIMEOUT` ou `STOPPED`.
3. Ler o log e corrigir a causa.
4. Limpar a seleção antiga e marcar só as linhas que realmente precisam rodar.
5. Conferir a configuração e clicar Iniciar.

- **EX-44** (Derivado de GR-18 e GR-42, não afirmado como atalho na fonte.) Filtrar por status de processamento e usar o checkbox do cabeçalho seleciona o conjunto de falhas.
- **EX-45** Para ações que alteram dados, recarregar as informações antes de repetir: um `TIMEOUT` pode ter sido aceito pelo Facebook, e repetir aplicaria a mudança duas vezes.
- **EX-46** Grupos de causa e tratamento previstos:

| Causa | Tratamento |
|---|---|
| Falta de permissão | corrigir o papel no Facebook ou tirar a linha do escopo |
| Dado de entrada | corrigir a configuração do utilitário e marcar só as linhas afetadas |
| Timeout | conferir o resultado real; se preciso, aumentar o tempo de espera |
| Sessão | logar de novo, atualizar dados, testar em uma linha |
| Limite temporário | esperar, reduzir o escopo ou aumentar o delay |

- **EX-47** O conjunto de falhas pode ser exportado à parte (IDs e mensagens) para repasse.

---

## 4. Lacunas e decisões abertas para o AdsPilot
1. Seleção x filtro: escolher entre "desmarca ao sair do filtro" (GR-19) e "seleção oculta continua valendo"; a fonte afirma as duas.
2. Utilitário oculto fica ligado ou não (EX-12): a fonte afirma as duas.
3. Resumo de impacto: não existe na fonte como tela; só confirmação da lista de utilitários.
4. Repetir falhas: fluxo manual na fonte; um botão "selecionar falhas" seria melhoria própria.
5. Sem valores na fonte: padrões e limites de Delay/Retry/Timeout, número de threads, tamanho de página, limite de linhas na exportação.
6. Sem detalhe na fonte: operadores de filtro, colunas cobertas pela busca, atalhos de teclado além de Ctrl/Command+C, ordenação multi-coluna, persistência do layout de colunas, formato do painel de log, nome/codificação dos arquivos exportados, lista de opções de cópia por tela.
