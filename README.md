# Solv (`solv-finance`) — Personal Finance & Shared Couple Goals

> **Versão atual:** `v0.4.0` (Open Finance Brasil + Carteira de Investimentos + Assistente IA Gemini + Detecção de Assinaturas)

Um **Progressive Web App (PWA)** gratuito, *mobile-first* e focado em privacidade para controle financeiro pessoal e acompanhamento de **metas conjuntas para casais** em tempo real — instalável na tela inicial do **iPhone (Safari)** e do **Android (Chrome)** sem custo de lojas.

---

## Principais Recursos

* **Meu Bolso (Início):** Métrica principal *"Livre para gastar no mês"* + **Teto Diário** calculado até o próximo pagamento.
* **Reserva Blindada 🔒:** Cofrinhos marcados como intocáveis aparecem no patrimônio, mas **nunca** inflam o saldo livre para gastar.
* **Nós Dois (Metas Conjuntas com Cofrinho Espelhado):** Cada parceiro mantém sua parte rendendo no próprio CPF/banco (aproveitando tetos de CDI turbinado e evitando confusão de IR), enquanto o app soma tudo em tempo real, calcula previsão de conclusão e exibe timeline com reações.
* **Raio-X (Gráficos Recharts):** Fluxo mensal, distribuição por categoria (incluindo *Sem categoria*), limites editáveis, ranking *Onde mais gastei*, mapa de parcelas futuras (6 meses), evolução patrimonial e calendário financeiro.
* **Open Finance Brasil (Pluggy v2):** Sincronização automática de contas, cartões (com fechamento/vencimento) e **Carteira de Investimentos** (CDBs, FIIs, Ações, ETFs, Fundos) + Cron diário.
* **Assistente IA & Regras Aprendidas (Gemini):** Chat financeiro contextual (`AiAssistantSheet`), categorização automática em lote, insights mensais em cache e aprendizado de regras ao editar lançamentos.
* **Detecção de Assinaturas & Explorador `/lancamentos`:** Identifica cobranças recorrentes para virar Conta Fixa em 1 clique e oferece histórico completo agrupado por dia.
* **Lançamento Rápido em PT-BR:** Campo mágico no botão `+` que entende frases como `"2 coxinhas 6 reais no inter"` ou `"depositei 200 no casamento no 99pay"` (com fallback por IA).
* **Importador OFX/CSV com Anti-Duplicidade:** Importa extratos offline no navegador evitando duplicação com lançamentos manuais/Telegram.
* **Modo Demo + Modo Nuvem (Supabase):** Roda localmente sem configuração nenhuma para testar, ou conectado ao Supabase com **RLS (privacidade estrita entre parceiros)** e **Realtime**.

---

## Stack Tecnológica

* **Frontend & API:** Next.js 15 (App Router) + React 19 + TypeScript
* **Visual & Gráficos:** Tailwind CSS + Lucide Icons + Recharts
* **Banco, Auth & Realtime:** Supabase (PostgreSQL + Row Level Security)
* **Hospedagem:** Vercel (Hobby Free)

---

## Como Rodar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. (Opcional) Configurar Supabase para sair do Modo Demo
cp .env.example .env.local

# 3. Rodar em desenvolvimento
npm run dev
```

Acesse `http://localhost:3000`.

### Scripts de Qualidade

```bash
npm test        # Testes unitários do motor financeiro e parser PT-BR
npm run typecheck
npm run lint
npm run build
```

---

## Roadmap

- [x] **Fase 1 (`v0.1.0`):** PWA instalável, 5 telas *Calm Finance*, Supabase RLS + Realtime, metas do casal, parser PT-BR e importador OFX/CSV.
- [ ] **Fase 2 (`v0.2.0`):** Bot do Telegram com Gemini Flash (texto, áudio e foto de cupom fiscal) no privado e no grupo do casal.
- [ ] **Fase 3 (`v0.3.0`):** Integração Open Finance Brasil via **Meu Pluggy** (Inter, Santander, PicPay, 99Pay) com detecção automática de depósitos esquecidos.
- [ ] **Fase 4 (`v0.4.0`):** Web Push nativo (VAPID) para iPhone e Android + alertas inteligentes de vencimento e teto diário.

---

## Licença

Distribuído sob a licença [MIT](LICENSE).
