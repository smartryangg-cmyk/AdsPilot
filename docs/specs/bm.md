# AdsPilot — Especificação Funcional: Business Manager (BM)

Fonte: documentação pública do eztool.vn (seção "Quản lý BM" + ferramentas de BM em outras
seções). Conteúdo descrito com palavras próprias; nada copiado literalmente. "Não documentado"
= a página não informa. A coluna **API oficial** indica o endpoint da Business Management API /
Graph API v26.0 que cobre a função, ou a razão de não ser coberta.

Convenção de categorias na coluna API oficial:
- **Viável** — há endpoint oficial equivalente.
- **Não disponível na API oficial** — depende de endpoints internos/UI do Facebook.
- **Fora do escopo** — abusivo (burlar limites/verificação/restrições, automação por
  cookie/senha, links de convite em massa para revenda, acesso oculto). Não deve ser replicado.
- **(verificar)** — mapeamento provável, a confirmar contra a referência oficial v26.0.

---

## 1. Colunas da grade de BM (tela "Quản lý BM")

A grade é preenchida conforme os "grupos de dados" carregados; colunas ficam vazias se o grupo
não foi carregado ou se a conta de origem não enxerga o BM. A documentação dá o significado,
mas quase nunca enumera os valores possíveis.

| Coluna (original) | Em português | Significado documentado | Valores |
|---|---|---|---|
| Trạng thái | Status | Estado atual do BM, conforme último carregamento | Não documentado (live/die implícito) |
| Tài khoản | Conta / Nome | Nome de exibição do BM | Texto livre |
| ID BM | ID do BM | Identificador do BM | Numérico |
| Ghi chú | Observação | Campo de nota do BM | Texto livre |
| Loại BM | Tipo de BM | Tipo/nível do BM | Não documentado (BM50/BM350 não explicados aqui) |
| Ngày tạo BM | Data de criação | Data/hora de criação do BM | Data |
| Quyền | Permissão | Papel da conta logada neste BM | Não documentado |
| BM | BM (relação) | Classificação da relação do BM exibido | Não documentado |
| Account BM | Contas do BM | Nº de contas de anúncio (TKQC) próprias do BM | Número |
| Account Share | Contas compartilhadas | Nº de contas de anúncio compartilhadas com o BM | Número |
| Đối tác | Parceiros | Nº de parceiros | Número |
| Page | Página | Info de Páginas do BM | Formato não documentado |
| Instagram | Instagram | Info de contas Instagram do BM | Formato não documentado |
| WhatsApp | WhatsApp | Info de WhatsApp do BM | Formato não documentado |
| Admin | Administradores | Nº de administradores | Número |
| Limit | Limite | Limite de criação/posse de contas de anúncio | Número |
| Tiền tệ | Moeda | Moeda da conta de anúncio do BM | Moeda |
| Nút kháng | Botão de apelação | Se a interface do FB oferece opção de apelar pelo BM | Sim/Não |
| Ngày Die | Data de bloqueio | Quando o BM foi desativado, se houver dado | Data |
| Trạng thái XMDN | Status de verificação de negócio | Status de verificação (business verification) do BM | Não documentado |
| Tiến trình | Progresso | Status/mensagem da última execução na linha (não é o status do BM) | Texto livre |

Notas da tela: carregar apenas os grupos necessários; "Làm mới" (atualizar) recarrega o grupo
de dados correto; colunas de contagem refletem só o que foi carregado; antes de rodar uma
ferramenta, conferir os objetos-alvo e ler a seção "Lưu ý" (Observações) da ferramenta. As
escolhas de "fonte de conta" e os nomes dos grupos de dados **não são documentados**.

**API oficial para popular a grade (leitura):** `GET /{business-id}` com `fields=` (name,
created_time, verification_status, vertical, ...); `GET /{business-id}/owned_ad_accounts`;
`GET /{business-id}/client_ad_accounts`; `GET /{business-id}/business_users`;
`GET /{business-id}/pending_users`; `GET /{business-id}/system_users`;
`GET /{business-id}/owned_pages` / `client_pages`; `GET /{business-id}/instagram_business_accounts`;
`GET /{business-id}/owned_businesses`. **Viável** para a maioria das colunas de leitura. Colunas
"Nút kháng", "Ngày Die" e "Trạng thái XMDN" dependem de estados internos → **(verificar)**.

---

## 2. Aplicativos e utilitários de BM

### 2.1 Aplicativos (Ứng dụng)

| Nome original | Em português | O que faz | Entradas / opções | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Check BM | Checar BM | Checa listas de IDs quanto a status do BM (Live/Die/Error), info detalhada, status de verificação XMDN (Đã/Chưa XMDN) e status de link de convite (Đã nhận/Chưa nhận) | 4 abas (Check BM, Check Info, Check XMDN, Check Link); 1 ID por linha; botões Bắt đầu, Copy, Xóa tất cả; contador "Đã check" | Cada ID cai em um grupo de resultado; erros contados à parte | **Viável** (parcial): `GET /{business-id}?fields=name,verification_status,created_time` cobre Live/Die/Info/XMDN. Status de **link de convite** = **não disponível na API oficial** (links são internos) |
| Đồng bộ BM | Sincronizar BM | Sessão em tempo real que conecta vários perfis/contas FB, compara os BMs de cada um, acha faltantes e coordena recebimento de links de BM entre contas | Modo de sessão (criar/entrar via código/link); Backup BM (Provider Tmail/Hotmail; API Auto/Graph/AGraph/ZGraph/Metasuite); Nhận link BM (Tên, Mật khẩu, bypass "Very Mail"); avançado (Số luồng, Delay) | Indicadores Online/BM/Thiếu/Tiến độ/Lỗi/Console log | **Fora do escopo**: orquestração multi-conta com senhas e recebimento de links de convite em massa |
| Quản lý link BM | Gerenciar links de BM | Armazena listas de links de BM em "Sheets" protegidas por senha, rastreia status de recebimento (Chưa/Đã/Chờ nhận, Lỗi), checa Live/Die por BM e encurta links (≤500/lote, 50 simultâneos; expira em 30 dias) | Criar/abrir Sheet (Tên, Mật khẩu), Nhập dữ liệu (`IDBM\|Link` ou `Link`), filtros (Via, status), Rút gọn link, Check Live/Die, Check Link, Xóa dòng | Status de recebimento + status do BM (Live/Die) + coluna Link rút gọn; cartões de resumo | **Fora do escopo / não disponível**: gestão em massa de links de convite (revenda); checagem Live/Die isolada = `GET /{business-id}` → viável |

### 2.2 Utilitários (Tiện ích BM) — 31 itens

| Nome original | Em português | O que faz | Entradas / opções principais | Resultado por linha | API oficial |
|---|---|---|---|---|---|
| Add thẻ | Adicionar cartão | Adiciona 1 cartão de pagamento a cada BM selecionado (país/moeda do Setup) | `Số thẻ\|Tháng\|Năm\|CVV\|Tên`; Quốc gia; Tiền tệ; distribuição Lần lượt/Ngẫu nhiên; validação Luhn; auto-concede Finance Editor | Sucesso mostra 4 últimos dígitos; erros do FB repassados | **Não disponível na API oficial**: Graph API não aceita PAN/CVV crus (funding source por número de cartão não é exposto; dado sensível PCI) |
| Backup BM | Backup de BM | Envia convites de business user (Admin/Other) a e-mails (reais/temporários/tag), mantém pendente, captura o link do convite ou sobe para Sheet, p/ outra conta guardar acesso de backup | Quyền (Admin/Other); SL; API; Token; Nhập code p/ BM Very; modos Link/Mail/Up Sheet | Log por BM/execução; coluna Link `BM ID\|link mời` | Convite legítimo = **Viável**: `POST /{business-id}/business_users` (email, role). Capturar link em e-mail temporário p/ acesso oculto de backup = **Fora do escopo** |
| Cập nhật quyền | Atualizar permissão | Sobe ou rebaixa o papel de usuários em vários BMs | Nâng/Hạ quyền; Đối tượng (todos exceto conta principal / por nome / conta principal quando suportado); keyword | Não documentado | **Viável**: `POST /{business-id}/business_users` (atualizar `role`) ou re-atribuição; ver `assigned_users` de ativos |
| Check Bm Die Selfie | Checar BM Die Selfie | Testa se o fluxo de apelação do FB abre a tela de vídeo-selfie; marca BMs qualificados como "Die Selfie" e salva ID+link de apelação | Seleção de BMs; Lọc/Bỏ lọc; caixa "ID BM Die Selfie" (`IDBM\|Link Kháng`) | Verde (pode apelar via selfie) / default (sem tela) / vermelho (falha) | **Fora do escopo**: sondar fluxos internos de apelação/verificação; sem endpoint oficial |
| Đẩy thẻ vào TKQC | Empurrar cartão p/ conta | Atribui cartões já existentes no BM às contas de anúncio escolhidas (não cria cartões) | Phạm vi thẻ (Tất cả/Theo setup por tipo+4 dígitos); Phạm vi TKQC (Tất cả/Dòng 1/Đối tác/Theo ID) | Log de totais sucesso/falha; "Gán thẻ... thất bại" | **Não disponível na API oficial / (verificar)**: atribuição de método de pagamento compartilhado do negócio a `act_` não é exposta pela Graph API |
| Đổi tên BM & User | Renomear BM e usuário | Renomeia o BM ou os business users dentro do BM; sufixo opcional | Danh sách tên; toggle Đổi tên người dùng; Hậu tố (Không/Random/Datetime/Lần lượt + Số bắt đầu); Phạm vi hiển thị | Por linha (labels não documentados) | Renomear BM = **Viável**: `POST /{business-id}` (name). Renomear usuário (nome do perfil FB) = **não disponível / (verificar)** |
| Đổi thông tin BM | Alterar info do BM | Atualiza dados legais/endereço/contato de BMs em massa | Modo Biểu mẫu (1 conjunto) ou Danh sách (10 colunas por `\|`): Tên pháp lý, Quốc gia (código), Địa chỉ, Địa chỉ 2, Tỉnh/TP, Khu vực, Mã bưu chính, SĐT, Trang web (http/https), Mã số thuế | Não documentado | **(verificar) / parcial Viável**: `POST /{business-id}` cobre alguns campos (name, vertical, endereço primário); dados legais/fiscais ligados a verificação são limitados |
| Hiện TKQC Read-Only | Exibir TKQC Read-Only | Restaura a visibilidade de contas de anúncio read-only ocultas (só revela, não cria) | Seleção de BMs; toggle; Bắt đầu | Não documentado | **Não disponível na API oficial / (verificar)**: operação de visibilidade interna; não há endpoint |
| Hủy lời mời | Cancelar convites | Cancela todos os convites pendentes de um BM (não afeta já aceitos) | Seleção de BMs; toggle; Bắt đầu | Nº de convites cancelados | **Viável**: `GET /{business-id}/pending_users` + `DELETE` do convite pendente |
| Hủy tài khoản pending | Cancelar contas pendentes | Cancela solicitações de conta de anúncio pendentes enviadas pelo BM | Seleção de BMs; API (Metasuite padrão / Graph) | Resultado por BM; "Hủy yêu cầu TKQC thất bại" | **(verificar)**: cancelamento de solicitação pendente de ad account (ex.: `pending_client_ad_accounts`) — confirmar disponibilidade v26.0 |
| Kích hoạt Page | Ativar Página | Reativa Páginas desativadas dentro de BMs | Seleção de BMs; toggle; Bắt đầu | Totais: sucesso/falha/puladas | **Não disponível na API oficial / (verificar)**: reativação de Página desativada é fluxo interno/apelação |
| Nhận link BM | Receber link de BM | Reautentica a conta FB selecionada e aceita vários convites de BM (lista manual ou via Sheet) | Tên, Mật khẩu; Số luồng; Delay; lista `link`/`bmId\|link`; Auto (Sheet); bypass Very Mail; thresholds de parada | Link thành công / Link thất bại | **Fora do escopo / não disponível**: aceitar convite é ação interna (clicar link); automação em massa com reautenticação por senha |
| Nhét dòng 1 BM | Inserir na linha 1 | Insere contas de anúncio (de uma lista de IDs) como contas próprias ("dòng 1") dos BMs-alvo | Số lượng TK/BM; API (Graph/Graph2/Metasuite/Metasuite Fast); List ID TK (`act_`/`ads_`) | Thành công / Thất bại | **(verificar)**: reivindicar/possuir ad account existente no negócio (fluxo de claim de ativo) — confirmar endpoint v26.0 |
| Nhóm tài sản BM | Grupos de ativos do BM | CRUD de grupos de ativos + adicionar TKQC/Page a um grupo; listar | Modo (criar/apagar/listar/add TKQC/add Page); Tên nhóm; Số lượng; Xóa tất cả/Theo ID; ID nhóm; Số lượng mỗi lượt (1–50); listas | `businessId\|assetGroupId\|name`; Thành công/Thất bại; "Thêm tài sản vào nhóm thất bại" | **Viável**: `POST /{business-id}/business_asset_groups`, `GET` (listar), `DELETE /{asset-group-id}`, e atribuição de ativos ao grupo |
| Quản lý quyền tài sản | Gerenciar permissões de ativos | Atribui/remove permissões de admins sobre ativos (TKQC, Page, grupo, Pixel, app, WhatsApp, Instagram) | Load User/Tài sản; Loại tài sản; Quản trị viên; Hành động (Chỉ định/Gỡ quyền); escopo (Tất cả/Theo ID/Theo tên); Lựa chọn quyền; Nguồn Dòng 1/2 | Por par usuário–ativo; "Cấp/Gỡ quyền tài sản thất bại" | **Viável**: `POST /{asset-id}/assigned_users` (user, tasks) e `DELETE /{asset-id}/assigned_users` (por tipo de ativo) |
| Tách Tk Read-Only | Separar conta Read-Only | Separa contas read-only do BM de origem, fecha e renomeia cada uma | Tên gốc; Thời gian chờ (opcional); seleção de BMs | Não documentado | **(verificar)**: remover compartilhamento = `DELETE`; fechar conta (`account_status`) é limitado na API; renomear = `POST /act_{id}` (name) |
| Tạo BM | Criar BM | Cria 1+ Business Managers em lote com a conta FB selecionada | Tên BM; Số lượng; Chế độ (BM350/BM50/cổng over/API 1/2/3); Dừng | Logs por BM; totais Thành công/Thất bại | **(verificar)**: criar BM-filho = `POST /{business-id}/owned_businesses`; criar BM top-level via API é restrito. Modos de burlar limite ("cổng over", BM350/BM50) = **Fora do escopo** |
| Tạo Page | Criar Página | Cria Páginas do Facebook dentro de cada BM selecionado, em lotes com delay | Danh sách tên Page; Danh sách bio (aleatório); Số lượng page (padrão 3); Delay (padrão 60) | Sucesso `Page ID\|BM ID`; Falha `Tên\|BM ID` | **Não disponível na API oficial / (verificar)**: criação de Página via Graph API é descontinuada para apps gerais |
| Tạo TKQC | Criar conta de anúncio | Cria 1+ contas de anúncio em cada BM; pode criar direto em BM parceiro ou compartilhar após criar | Tên TKQC; Số lượng; Delay; Tiền tệ; Timezone; API; Version (v25/v19/v17); Chế độ (atual/parceiro/share); ID BM; Vai trò (Admin/Nhà QC/Nhà PT) | "Thành công: X - Thất bại: Y"; FINISHED verde/vermelho | **Viável**: `POST /{business-id}/adaccount` (name, currency, timezone_id, end_advertiser, media_agency, partner); compartilhamento via `assigned_users`/client |
| Tạo TKQC Read-Only | Criar TKQC Read-Only (WABA) | Cria contas WABA em cada BM; antes aceita termos e preenche o perfil do BM com dados US aleatórios | Tên WABA; Số lượng (padrão 4); API (Api 1–4) | Lista o WABA ID de cada criada | **Fora do escopo / (verificar)**: criação de WABA tem fluxo oficial de onboarding, mas o efeito colateral de sobrescrever dados legais do BM com dados falsos aleatórios não deve ser replicado |
| Tạo ứng dụng | Criar aplicativo | Cria um app sob os BMs selecionados | Tên ứng dụng; Email liên hệ; Mật khẩu (reauth); Thoát BM sau khi tạo (checkbox) | "Thoát BM thất bại" | **Não disponível na API oficial / (verificar)**: criação de app exige conta de desenvolvedor; não é exposta na Business Management API |
| Thay mail BM | Trocar e-mail do BM | Troca e verifica o e-mail do business user da conta operadora, via caixa temporária que recebe o código | Provider (Tmail padrão); e-mail e código automáticos | Sucesso só após FB aceitar código; "Email mới chưa được xác minh" | **Fora do escopo / não disponível**: alterar e-mail de contato do business user não é exposto; usa caixa temporária + captura de código de verificação |
| Thêm Instagram vào BM | Adicionar Instagram ao BM | Adiciona contas Instagram (via cookies colados) aos BMs | Nhập IG (cookies, 1/linha); Chọn; Thêm vào BM (Số lượng, Delay); Kích BM (não suportado) | Coluna Trạng thái (não usada/erro login/nº falhas/BM adicionado); "Thành công: X - Thất bại: Y" | **Fora do escopo**: autenticação por cookies de IG. Caminho oficial seria vincular IG via Página/OAuth: `POST /{business-id}/instagram_business_accounts` (verificar) |
| Thêm tài sản cho user | Adicionar ativos ao usuário | Atribui contas de anúncio (TKQC) a business users do BM (só ad account; Page não implementado) | Loại tài sản (Tài khoản); Người nhận (conta/por nome/lista de IDs); Phạm vi TKQC (Dòng 1/Dòng 2/lista); Load User/Tài sản | Painéis Thành công/Thất bại | **Viável**: `POST /{ad-account-id}/assigned_users` (user, tasks) ou via `/{business-user-id}` |
| Thoát BM | Sair do BM | Remove o acesso da conta operadora dos BMs selecionados | API (Metasuite/Metasuite Vip/Graph); IDBM Mồi (só Vip) | Sucesso/falha por BM; "Thoát BM thất bại" | **Viável** (sair/remover usuário): `DELETE /{business-id}/business_users`. Modo Metasuite Vip (remove usuário de outro BM via BM "isca") = **(verificar)/fora do escopo** |
| Thu hồi Token System User | Revogar token de System User | Revoga todos os tokens dos system users de cada BM; limpa valores na tabela | Seleção de BMs; Bắt đầu | Status por system user; totais; "Chuẩn bị thông tin xác thực thất bại" | **(verificar) / parcial**: `GET /{business-id}/system_users`; revogar/regenerar token de system user tem suporte limitado na API |
| Xóa BM vĩnh viễn | Excluir BM permanentemente | Agenda a exclusão permanente de BMs | Seleção de BMs; toggle; Bắt đầu | "Xóa BM thất bại" | **Não disponível na API oficial**: não há endpoint para excluir um business |
| Xóa Đối Tác | Remover parceiros | Remove relações de parceria (BMs parceiros) de um BM de origem | Phạm vi (Tất cả/Theo ID); lista de IDs de BM parceiro | "Tải danh sách... thất bại" / "Xóa đối tác BM thất bại" | **(verificar)/Viável**: `DELETE` da parceria (ex.: `/{ad-account}/agencies`, business compartilhado / managed) |
| Xóa QTV | Remover administradores | Remove admins/funcionários de um BM em massa (todos/por ID/por nome) | Phạm vi; Loại admin (FB/IG/todos); Load User; Bỏ qua; proteção da conta operadora e do dono | "Xóa QTV thất bại" | **Viável**: `DELETE /{business-id}/business_users` |
| Xóa TK IG | Remover conta Instagram | Desvincula as contas Instagram ligadas aos BMs | Seleção de BMs; toggle; Bắt đầu | "Tải danh sách Instagram... thất bại" / "Xóa tài khoản Instagram thất bại" | **(verificar)/Viável**: `DELETE` do vínculo IG (`instagram_business_accounts` / assigned) |
| Xóa TK Share | Remover contas compartilhadas | Remove contas de anúncio compartilhadas com os BMs (não exclui no dono) | Chế độ (Tất cả/Chỉ live/Chỉ die/Pending/Theo ID); caixa de IDs (`act_`) | Caixas Thành công/Thất bại com IDs | **Viável**: `DELETE /{business-id}/client_ad_accounts` (ou remover share do ad account) |

---

## 3. Ferramentas de BM fora do grupo "Quản lý BM" (contexto adicional)

A documentação lista variantes de BM em outras seções (Perfil/Ads/Pixel/Fanpage). As de
**Tiện ích Profile** foram lidas; são equivalentes às acima, mas rodam por "Profile" (sessão de
login própria por perfil):

| Nome original | Em português | Equivale a | API oficial |
|---|---|---|---|
| Backup BM (Profile) | Backup de BM por perfil | Backup BM | `POST /{business-id}/business_users` (convite legítimo); captura de link = **fora do escopo** |
| Nhận link BM (Profile) | Receber link por perfil | Nhận link BM | **Fora do escopo / não disponível** (aceite de convite é interno; automação por senha) |
| Tạo BM (Profile) | Criar BM por perfil | Tạo BM | **(verificar)**: `POST /{business-id}/owned_businesses`; modos de limite = fora do escopo |
| Thoát BM (Profile) | Sair do BM por perfil | Thoát BM | **Viável**: `DELETE /{business-id}/business_users` |
| Add TKQC Vào Dòng 2 Bm | Add TKQC na linha 2 | compartilhar ad account c/ BM parceiro | **Viável/(verificar)**: compartilhamento via `client_ad_accounts`/`assigned_users` |

Outras entradas relacionadas a BM (não abertas em detalhe, fora do escopo desta parte):
Tiện ích Ads (Chỉ định đối tác, Nhét/Xoá dòng 2 BM, Xóa đối tác), Tiện ích Pixel (Thêm/Gỡ đối
tác), Tiện ích Fanpage (Add Page vào BM, Cấp quyền User, Chỉ định/Xóa đối tác, Xóa Page khỏi BM,
Xóa QTV Page) — a maioria mapeia para `assigned_users`/`client_*`/parceria, a confirmar.

---

## 4. Resumo por categoria (34 itens: 3 apps + 31 utilitários)

- **Viável (19):** Check BM, Cập nhật quyền, Đổi tên BM & User, Đổi thông tin BM, Hủy lời mời,
  Hủy tài khoản pending, Nhét dòng 1 BM, Nhóm tài sản BM, Quản lý quyền tài sản, Tách Tk
  Read-Only, Tạo BM, Tạo TKQC, Thêm tài sản cho user, Thoát BM, Thu hồi Token System User,
  Xóa Đối Tác, Xóa QTV, Xóa TK IG, Xóa TK Share. (vários marcados "verificar")
- **Não disponível na API oficial (7):** Add thẻ, Đẩy thẻ vào TKQC, Hiện TKQC Read-Only,
  Kích hoạt Page, Tạo Page, Tạo ứng dụng, Xóa BM vĩnh viễn.
- **Fora do escopo (8):** Đồng bộ BM, Quản lý link BM, Backup BM, Check Bm Die Selfie,
  Nhận link BM, Tạo TKQC Read-Only, Thay mail BM, Thêm Instagram vào BM.
