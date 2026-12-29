# Changelog

Todas as mudanças notáveis do **Solv (`solv-finance`)** serão documentadas neste arquivo.

## [0.4.0] - 2026-12-18

### Added
- **Detecção Automática de Assinaturas (`detectSubscriptionCandidates`):** Identifica cobranças mensais recorrentes nos extratos e permite cadastrar como conta fixa em 1 clique (com aviso `no cartão` e proteção para não descontar duas vezes no *Livre para gastar*).
- **Explorador Completo `/lancamentos`:** Página dedicada com seletor de mês (incluindo parcelas futuras), busca, filtros por tipo/categoria/conta, totais e agrupamento por dia.
- **Insights do Raio-X & Início:** Fatia `"Sem categoria"` na distribuição, ranking `"Onde mais gastei"` (top 8 estabelecimentos do mês) e indicador de saldo após quitação das faturas abertas no Início.

## [0.3.0] - 2026-12-18

### Added
- **Categorização Inteligente & Regras (`005_smart_categorization_ai.sql`):** Edição de lançamentos (`TransactionEditSheet`) aprende regras em `public.category_rules` (aplicando em lançamentos parecidos e futuras sincronizações Pluggy).
- **Assistente Financeiro com IA (Gemini):** Chat contextual (`/api/ai/chat` + `AiAssistantSheet` acessível no cabeçalho), categorização automática em lote (`/api/ai/categorize`), insights mensais em cache (`/api/ai/insights` em `public.ai_insights`) e interpretação natural no lançamento rápido (`/api/ai/parse-entry`), com sanitização de PII (`scrubPII`).

## [0.2.0] - 2026-12-18

### Added
- **Open Finance Brasil (Pluggy v2):** Fluxo oficial via Pluggy Connect + MeuPluggy com paginação por cursor (`GET /v2/transactions` e `GET /v2/investments`), vínculo manual por `Item ID` e Cron diário (`/api/cron/sync-pluggy`).
- **Carteira de Investimentos (`InvestmentsPortfolioCard`):** Tabela `public.investments` (migration `004_open_finance_data_quality.sql`) com alocação por classe (Renda Fixa, FIIs, Ações, ETFs, Fundos), rendimento acumulado e taxa `% CDI` automática.
- **Qualidade de Dados & Diagnóstico:** Deduplicação de `external_id` no banco, atualização automática de lançamentos não editados (`user_edited = false`), detecção de transferência de fatura/cofrinho, dias de fechamento/vencimento do cartão, categorias `Rendimentos`, `Assinaturas` e `Educação`, e endpoint `/api/pluggy/diagnostics`.

## [0.1.1] - 2026-12-08

### Added
- **Security Hardening:** Migration `002_couple_rpc_and_security.sql` com índices B-tree nas chaves de RLS e funções RPC `SECURITY DEFINER` (`create_couple_space`, `join_couple_by_code` com trava de no máximo 2 membros, e `regenerate_couple_invite_code`) com `search_path` travado.
- **Next.js SSR Middleware & Security Headers:** Renovação automática de sessão Supabase (`src/middleware.ts`) + HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` e `Content-Security-Policy` em `next.config.ts`.
- **CRUD Completo & Zero Mock:** Cadastro/edição/exclusão de contas bancárias, cofrinhos e cartões, transferências entre contas, pagamento de fatura, contas fixas recorrentes (com baixa mensal), edição completa de transações com estorno de saldo, parcelamentos reais (`1/N..N/N`), divisão flexível (`50/50`, `60/40`, `70/30`), acerto de contas do casal e exportação CSV com proteção contra formula injection.
- **Raio-X 100% Real:** Seletor de mês, gráficos alimentados exclusivamente pelas transações reais, edição de limites por categoria e Calendário Financeiro Mensal.
- **Perfil & Mobile UX:** `ProfileSheet` com seleção de avatar emoji, salário líquido, dia do pagamento e botão Sair; botão de login visível no mobile.
- **CI:** Pipeline GitHub Actions rodando `test`, `typecheck`, `lint` e `build`.

## [0.1.0] - 2026-12-08

### Added
- Estrutura inicial Next.js 15 PWA instalável no iOS (Safari) e Android (Chrome).
- Schema Supabase (`001_initial_schema.sql`) com RLS estrito e Realtime.
- Motor financeiro com Reserva Blindada, estimativa CDI, parser rápido em PT-BR e importador OFX/CSV.
