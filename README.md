# AdsPilot

Painel em React para gestores de Meta Ads. Inspirado nas funções de ferramentas como o eztool, com marca e código próprios, e usando **apenas a API oficial da Meta** (Graph API / Marketing API).

## Funcionalidades

| Área | O que faz |
|---|---|
| Visão geral | Investimento, resultados, CTR e alertas de contas/campanhas com problema |
| Contas de anúncio | Status, motivo de bloqueio, gasto, saldo, limite, forma de pagamento, BM; filtro, seleção, copiar IDs, exportar CSV |
| Campanhas | Campanhas → conjuntos → anúncios, métricas por período, ligar/pausar em lote, editar orçamento diário |
| Pixels | Saúde (último evento), contas que compartilham o pixel, volume por evento |
| Business Managers | Verificação, nº de contas e páginas, pessoas e funções |
| Minhas páginas | Páginas administradas e posts recentes |
| Mensagens | Caixa unificada do Messenger de todas as páginas, respostas rápidas |
| Resposta automática | Regras por palavra-chave para comentários das suas páginas, com revisão antes de enviar |
| Publicar em páginas | Publica ou agenda o mesmo post em várias páginas |
| Biblioteca | Textos e links salvos para reutilizar |
| Processar texto | Remover duplicadas, ordenar, prefixo/sufixo, substituir (regex), comparar listas, dividir em blocos, extrair e-mails/links |
| Extrair IDs | Lê IDs de links de perfil, página, grupo, post, conta de anúncio, BM |

Não inclui (de propósito): gestão de contas clone, e-mail temporário para OTP, extração de membros de grupos, curtidas/comentários/seguir automáticos. Isso viola os Termos da Meta e derruba contas.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento
npm run build        # build em dist/
npm run build:single # um único index.html em dist-single/
```

Abra **Configurações**, desligue o modo demonstração e cole um token com as permissões:
`ads_read, ads_management, business_management, pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement, pages_messaging`.

O token fica no `localStorage` do navegador e só é enviado para `graph.facebook.com`. Para produção, o ideal é mover as chamadas para um backend.

## Estrutura

```
src/
  api.js            cliente da Graph API + modo demonstração
  mock.js           dados fictícios
  App.jsx           layout, menu e rotas (hash)
  components/ui.jsx componentes e helpers
  pages/*.jsx       uma tela por funcionalidade
```
