# AdsPilot

Painel em React para gestores de Meta Ads: contas de anúncio, campanhas, Business Managers, pixels e páginas em grades com ações em lote. Marca e código próprios, usando **apenas a API oficial da Meta** (Graph API / Marketing API v26.0).

Abre em **modo demonstração**, com dados fictícios servidos por um servidor Graph de mentira em memória. O modo real usa o mesmo código, só troca o destino das chamadas.

## Como funciona

Cada tela de gerenciamento tem uma **grade** e um **painel de utilitários**:

- Grade: busca (aceita colar vários IDs), filtros gerais e por coluna, ordenar, fixar/ocultar/reordenar/redimensionar colunas, seleção por caixa ou arrastando células, copiar (Ctrl+C e menu de contexto), exportar Excel e CSV, paginação.
- Painel: ligue um ou mais utilitários, preencha os campos e clique em **Iniciar**. A execução roda linha a linha, com progresso e log por linha, Parar, resumo no fim e "Selecionar falhas" para repetir só o que deu errado.
- Fluxo: espera entre linhas, tentativas, tempo limite, linhas em paralelo e parar no primeiro erro.
- Ações difíceis de desfazer pedem confirmação.

## Telas

| Tela | Colunas | Utilitários |
|---|---|---|
| Contas de anúncio | 24 | 11: verificar, renomear, nota, limite de gasto, conceder/remover pessoas, sair, BM parceiro, criar campanha pausada, excluir campanhas |
| Campanhas | 31 | 11: ativar, pausar, arquivar, excluir, renomear, duplicar, orçamento, estratégia de lance, regras por gasto e por custo por resultado |
| Conjuntos | 36 | 12: os de campanha mais limite de lance e datas de veiculação |
| Anúncios | 30 | 9 |
| Business Managers | 30 | 18: convites, papéis, remover pessoas, sair, atribuir ativos, criar conta de anúncio, parceiros, solicitar ativos, criar pixel, usuário do sistema, grupo de ativos |
| Pixels | 18 | 13: compartilhar com contas e BMs, pessoas, correspondência avançada, evento de teste pela API de Conversões, criar pixel, código base |
| Minhas páginas | 30 | 11: alterar informações, publicar/despublicar, publicar post, pessoas, parceiros, webhooks, insights |
| Posts das páginas | 14 | 7: editar, ocultar, publicar agora, reagendar, comentar como a página, excluir |

Outras telas: **Visão geral**, **Mensagens** (caixa do Messenger com respostas rápidas e aviso da janela de 24 h), **Resposta automática** (regras para comentários das suas páginas, com revisão antes de enviar), **Publicar em páginas**, **Biblioteca** (textos com variações `{a|b|c}`), **Processar texto**, **Extrair IDs**, **Cobertura** (o que existe em cada tela e o que ficou de fora, com o motivo) e **Configurações** (token e permissões, tema, aviso no Telegram, exportar/importar dados locais).

## O que não faz, de propósito

Contas clone ou perfis falsos, guardar senha/cookie/2FA do Facebook, cartões (adicionar, trocar, rodízio), burlar restrição, verificação ou limites, raspar UIDs de pessoas ou membros de grupos, curtir/comentar/seguir/entrar em grupos em massa, links de convite de BM em massa, e-mail temporário para OTP, endpoints internos do Facebook. Isso viola os Termos da Meta e derruba contas. A tela Cobertura lista cada item.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento (http://localhost:5173)
npm run build        # build em dist/
npm run build:single # um único index.html em dist-single/
npm test             # testes unitários (vitest)
npm run test:e2e     # testes de tela (puppeteer; precisa do Chrome e do servidor de desenvolvimento; E2E_BASE muda o endereço)
```

Para usar contas reais, abra **Configurações**, desligue o modo demonstração e cole um token com as permissões que for usar:
`ads_read, ads_management, business_management, pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement, pages_messaging, pages_manage_metadata`. O botão **Verificar** mostra o que falta para cada tela.

O token fica no `localStorage` do navegador e só é enviado para `graph.facebook.com`. Para produção, o ideal é mover as chamadas para um backend.

Os utilitários foram testados contra o servidor de mentira. Chamadas marcadas com `// verificar em conta real` no código seguem a documentação da Meta, mas ainda não foram confirmadas numa conta de verdade: teste primeiro em uma conta de pouco risco.

## Estrutura

```
src/
  api/client.js        cliente único da Graph API (real ou demonstração)
  mock/                servidor Graph de mentira: server.js, seed-base.js, handlers/*.js
  core/                DataGrid, UtilityPanel, ManagerScreen, runner (motor de execução), exportData, theme, notify
  resources/<id>/      uma tela de gerenciamento: colunas, filtros, utilitários, itens fora do escopo
  pages/*.jsx          telas avulsas
  tools/*.js           lógica pura (texto, IDs, spintax, agendamento)
docs/CONTRACT.md       contrato interno para criar um recurso novo
docs/specs/*.md        especificações funcionais
tests/unit, tests/e2e  testes
```
