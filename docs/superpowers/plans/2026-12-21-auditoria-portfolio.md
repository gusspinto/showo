# Auditoria de Portfolio por IA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o lead magnet estático (`/portfolio-checklist`) por uma análise pessoal do CV/LinkedIn gerada por IA, com gate em duas etapas (email arranca a análise, conta Showo mostra o resultado).

**Architecture:** Página nova (`/auditoria-portfolio`) recolhe email + texto/PDF e chama uma edge function que analisa com a API da Anthropic e grava o resultado numa tabela nova, sem RLS pública (só service role). O resultado só é lido por uma segunda edge function autenticada, chamada depois de login/registo via o mecanismo `?next=` que `Register.jsx` já suporta.

**Tech Stack:** React + Vite, Supabase (Postgres + Edge Functions, Deno), API da Anthropic.

**Spec:** `docs/superpowers/specs/2026-12-21-auditoria-portfolio-design.md`

## Global Constraints

- Nunca mexer na lógica do portfolio score existente (regra fixa do CLAUDE.md) — este critério de pontuação é novo e separado.
- Testar visualmente (Playwright) antes de dar qualquer tarefa de UI como concluída: claro/escuro, mobile/desktop, consola sem erros.
- Qualquer função SQL com pgcrypto/extensions define `search_path` explícito.
- Trabalho vai para `dev`, sem PR, sem pedido para `main`.
- Entrada de dados: só texto colado ou upload de PDF — nunca URL do LinkedIn (scraping bloqueado).
- 1 análise grátis por email (sem CAPTCHA).
- A frase citada como "mais fraca" tem de vir literalmente do texto que a pessoa colou, nunca inventada pela IA.

## Review Focus

- Email repetido a pedir 2ª análise grátis: deve ser recusado com mensagem clara, não re-executar a IA nem gerar custo novo.
- Texto colado vazio ou demasiado curto (ex: 3 palavras): a IA não deve inventar uma "frase fraca" sobre nada — a função deve validar um tamanho mínimo antes de chamar a IA.
- PDF que falha a extrair texto (imagem escaneada, ficheiro corrompido): a página deve mostrar um erro claro, não ficar presa em "a verificar".
- Pessoa que faz login com uma conta já existente (não é signup) depois de pedir uma auditoria: o `claim` do resultado tem de funcionar também no login, não só no registo novo.
- Resultado reclamado por uma conta e depois pedido outra vez pelo mesmo email a partir de outra conta: o segundo `claim` deve ser recusado (resultado já pertence à primeira conta), não sobrescrito.

---

## Task 1: Tabela `portfolio_audits`

**Files:**
- Create: `supabase/migrations/<timestamp>_portfolio_audits.sql`

**Interfaces:**
- Produces: tabela `public.portfolio_audits` com colunas `id uuid primary key default gen_random_uuid()`, `email text not null`, `input_text text not null`, `result jsonb`, `status text not null default 'pending'` (`pending` | `done` | `error`), `claimed_by uuid references profiles(id)`, `created_at timestamptz not null default now()`. Índice em `email`. RLS ligada, sem nenhuma política (nem para `anon` nem `authenticated`) — só acedida via service role dentro de edge functions.

- [ ] **Step 1: Escrever a migração** com a tabela acima, `enable row level security` e nenhuma `create policy` (deny-all por omissão).
- [ ] **Step 2: Aplicar a migração** via `mcp__Supabase__apply_migration` (ou `apply_migration` tool disponível) contra o projeto `kctdlnqiomxypvesdify`.
- [ ] **Step 3: Confirmar com SQL direto** que `anon` e `authenticated` não conseguem `select`/`insert` na tabela (`has_table_privilege`), e que a tabela existe com as colunas esperadas (`information_schema.columns`).
- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/<timestamp>_portfolio_audits.sql
git commit -m "feat(auditoria-portfolio): cria tabela portfolio_audits"
```

---

## Task 2: Edge function `submit-portfolio-audit`

**Files:**
- Create: `supabase/functions/submit-portfolio-audit/index.ts`

**Interfaces:**
- Consumes: tabela `portfolio_audits` (Task 1).
- Produces: endpoint POST que recebe `{ email: string, inputText: string }` e devolve `{ auditId: string }` em sucesso, ou um erro 4xx com `{ error: string }` (`"already_used"` se o email já tem uma auditoria, `"text_too_short"` se `inputText` tiver menos de 200 caracteres, `"analysis_failed"` se a chamada à IA falhar).

- [ ] **Step 1: Escrever o handler** que valida `email` e `inputText` (mínimo 200 caracteres, rejeita vazio), verifica com service role se já existe uma linha `portfolio_audits` para este `email` (se sim, devolve `already_used` sem chamar a IA), senão insere uma linha `status: 'pending'`.
- [ ] **Step 2: Montar o prompt da Anthropic** pedindo um JSON de saída com exatamente estas chaves: `weakest_sentence` (string, citada literalmente de `inputText`), `eight_second_fail` (string, o que faz um recrutador saltar o perfil), `score` (número 1-100, critério próprio definido no prompt: clareza de resultados quantificados, especificidade de tecnologias, ação própria vs. linguagem coletiva "nós"), `percentile_label` (string curta, ex: "entre os 20% mais fracos que já vimos" — nunca um número de amostra real que não existe, só linguagem qualitativa).
- [ ] **Step 3: Chamar a API da Anthropic**, gravar o resultado em `result` e `status: 'done'` na linha correspondente; em erro da chamada, gravar `status: 'error'` e devolver `analysis_failed`.
- [ ] **Step 4: Deploy da função** (`deploy_edge_function`, `verify_jwt: false` — esta função é pública, chamada antes de login).
- [ ] **Step 5: Testar com `test_user_id`/chamada direta**: um texto válido gera `auditId` com `status: done` e `result` preenchido; um texto repetido com o mesmo email devolve `already_used`; um texto de 10 caracteres devolve `text_too_short` sem chamar a IA.
- [ ] **Step 6: Commit**

```bash
git add supabase/functions/submit-portfolio-audit/index.ts
git commit -m "feat(auditoria-portfolio): edge function de submissao e analise"
```

---

## Task 3: Edge function `get-portfolio-audit` (autenticada, com claim)

**Files:**
- Create: `supabase/functions/get-portfolio-audit/index.ts`

**Interfaces:**
- Consumes: tabela `portfolio_audits` (Task 1), JWT do pedido (utilizador autenticado).
- Produces: endpoint POST que recebe `{ auditId: string }`, exige `Authorization` com JWT válido, devolve `{ result: {...} }` em sucesso. Regras:
  - Se `claimed_by` for `null`: associa `claimed_by = auth.uid()` e devolve o resultado (claim ao primeiro acesso).
  - Se `claimed_by` já for o próprio utilizador: devolve o resultado na mesma (reentrada idempotente).
  - Se `claimed_by` for outro utilizador: devolve erro 403 `{ error: "already_claimed" }`.
  - Se `status` não for `done`: devolve `{ error: "not_ready" }`.

- [ ] **Step 1: Escrever o handler** com a lógica de claim acima, usando o `auth.uid()` extraído do JWT do pedido (via `supabase.auth.getUser()` com o token recebido).
- [ ] **Step 2: Deploy da função** (`verify_jwt: true` — esta função exige sessão).
- [ ] **Step 3: Testar**: com uma conta de teste real (`Claude QA`), simular claim de uma auditoria pendente (criada na Task 2) e confirmar que `claimed_by` fica preenchido; tentar reclamar a partir de uma segunda conta e confirmar `already_claimed`.
- [ ] **Step 4: Commit**

```bash
git add supabase/functions/get-portfolio-audit/index.ts
git commit -m "feat(auditoria-portfolio): edge function de leitura com claim"
```

---

## Task 4: Página `/auditoria-portfolio`

**Files:**
- Create: `src/pages/AuditoriaPortfolio.jsx`
- Create: `src/pages/AuditoriaPortfolio.css`
- Modify: `src/App.jsx` (nova rota, lazy-loaded, seguindo o padrão de `PortfolioChecklist`)

**Interfaces:**
- Consumes: `submit-portfolio-audit` (Task 2) via `supabase.functions.invoke`.
- Produces: rota pública `/auditoria-portfolio` que, após submissão bem-sucedida, redireciona para `/register?next=/auditoria-portfolio/resultado%3Fid%3D<auditId>&utm_source=lead_magnet&utm_campaign=auditoria_portfolio`.

- [ ] **Step 1: Construir o formulário**: campo de email, textarea para colar texto (placeholder a pedir About + Experience do LinkedIn) e um input de upload de PDF como alternativa (extração de texto do PDF no browser, reaproveitando a biblioteca já usada em `handleAnalyzeFiles` do fluxo de `/novo`, a confirmar qual é ao abrir esse ficheiro).
- [ ] **Step 2: Reaproveitar o timer de escassez e o ecrã de "fila"** de `PortfolioChecklist.jsx` (mesmas constantes `TIMER_SECONDS`, `VERIFY_MS`, mesmo padrão de `localStorage` para o deadline, adaptado a esta página).
- [ ] **Step 3: No submit**, chamar `submit-portfolio-audit`; em sucesso, mostrar um ecrã "A tua análise está pronta" com um botão/link único para `/register?next=...` (ver Produces acima); em erro `already_used`, mostrar mensagem direta a dizer que este email já tem uma análise e a convidar a fazer login; em `text_too_short`, pedir mais texto sem submeter.
- [ ] **Step 4: Registar o evento** `trackEvent('lead_magnet_viewed', { magnet: 'auditoria_portfolio' })` no mount e `trackEvent('lead_magnet_submitted', { magnet: 'auditoria_portfolio' })` no sucesso do submit (mesmo padrão já usado em `PortfolioChecklist.jsx`).
- [ ] **Step 5: Adicionar a rota** em `src/App.jsx`, lazy-loaded, igual ao padrão de `PortfolioChecklist`.
- [ ] **Step 6: Testar com Playwright** (conta de teste `Claude QA`, texto de exemplo com mais de 200 caracteres): submissão completa até ao redirect para `/register?next=...`, claro/escuro, mobile/desktop, consola sem erros.
- [ ] **Step 7: Commit**

```bash
git add src/pages/AuditoriaPortfolio.jsx src/pages/AuditoriaPortfolio.css src/App.jsx
git commit -m "feat(auditoria-portfolio): pagina publica de submissao"
```

---

## Task 5: Fazer `Login.jsx` respeitar `?next=`

**Files:**
- Modify: `src/pages/Login.jsx`

**Interfaces:**
- Consumes: query param `next` da URL (mesma convenção que `Register.jsx` já usa: `rawNext.startsWith('/') && !rawNext.startsWith('//')`).
- Produces: após login bem-sucedido, navega para `nextPath ?? '/dashboard'` em vez do destino fixo atual.

Confirmado por grep que `Login.jsx` hoje não lê `next` — só `Register.jsx` o faz. Alguém com conta Showo já existente que peça uma nova auditoria passa pelo login, não pelo registo, por isso sem isto o claim nunca chega a acontecer para utilizadores existentes.

- [ ] **Step 1: Ler `next` da query string** no mount de `Login.jsx`, com a mesma validação de `Register.jsx` (só aceita caminho relativo começado por `/`, nunca `//`).
- [ ] **Step 2: Usar esse valor no `navigate()` pós-login bem-sucedido**, no lugar do destino fixo atual.
- [ ] **Step 3: Testar com Playwright**: login de uma conta de teste já existente via `/login?next=/dashboard%3Ffoo%3Dbar` chega mesmo a esse destino.
- [ ] **Step 4: Commit**

```bash
git add src/pages/Login.jsx
git commit -m "fix(login): respeita o parametro next, como o registo ja faz"
```

---

## Task 6: Página de resultado `/auditoria-portfolio/resultado`

**Files:**
- Create: `src/pages/AuditoriaPortfolioResultado.jsx`
- Modify: `src/App.jsx` (nova rota autenticada)

**Interfaces:**
- Consumes: `get-portfolio-audit` (Task 3), query param `id` da URL.
- Produces: rota autenticada `/auditoria-portfolio/resultado?id=<auditId>` que mostra os 3 pontos da análise e fecha com um CTA para o dashboard/criação de projeto real.

- [ ] **Step 1: Construir o ecrã de resultado**: mostra `weakest_sentence` (citada, com aspas, deixando claro que é texto da própria pessoa), `eight_second_fail`, `score`/`percentile_label` como um selo visual. Fecha com uma frase explícita: isto é o diagnóstico, a correção automática é feita a criar o portefólio no Showo — e um botão para `/novo` (ou `/dashboard`, a confirmar qual já é o destino padrão pós-signup no projeto).
- [ ] **Step 2: Ao montar**, chamar `get-portfolio-audit` com o `id` da query string; tratar `not_ready` (mostra "ainda a processar, tenta recarregar em instantes"), `already_claimed` (mostra mensagem a dizer que esta análise já está associada a outra conta) e sucesso (mostra o resultado).
- [ ] **Step 3: Adicionar a rota autenticada** em `App.jsx`, seguindo o padrão de proteção de rota já usado por outras páginas autenticadas do projeto (a confirmar qual componente de guarda de rota o projeto usa, ex. `<RequireAuth>` ou equivalente).
- [ ] **Step 4: Testar com Playwright**: fluxo completo desde `/auditoria-portfolio` → submissão → `/register?next=...` → criar conta real de teste → chegar a `/auditoria-portfolio/resultado` e ver o resultado da própria análise. Claro/escuro, mobile/desktop, consola sem erros. Apagar a conta de teste e a linha `portfolio_audits` gerada no fim.
- [ ] **Step 5: Commit**

```bash
git add src/pages/AuditoriaPortfolioResultado.jsx src/App.jsx
git commit -m "feat(auditoria-portfolio): pagina de resultado pos-signup"
```

---

## Task 7: Remover/redirecionar o lead magnet antigo

**Files:**
- Modify: `src/App.jsx`

**Interfaces:**
- Consumes: rota antiga `/portfolio-checklist` (Task anterior, já em produção).

- [ ] **Step 1: Decidir e aplicar**: redirecionar `/portfolio-checklist` para `/auditoria-portfolio` (mantém qualquer link já partilhado a funcionar) em vez de apagar a rota antiga de imediato.
- [ ] **Step 2: Testar** que `/portfolio-checklist` redireciona corretamente, sem erro de consola.
- [ ] **Step 3: Commit**

```bash
git add src/App.jsx
git commit -m "feat(auditoria-portfolio): redireciona lead magnet antigo para o novo"
```

---

## Self-Review Notes

- Cobertura da spec: gate em duas etapas (Tasks 4+5), 3 pontos da análise (Task 2), critério próprio de pontuação (Task 2), entrada por texto/PDF (Task 4), limite de 1 grátis por email (Task 2), timer de escassez reaproveitado (Task 4), fecho a apontar para correção paga (Task 5) — todos cobertos.
- Review Focus coberto: email repetido (Task 2, step 5), texto curto (Task 2, steps 1+5), PDF que falha extração (Task 4, a tratar como erro de leitura antes mesmo de chamar a função), claim por login em vez de signup (Task 5, nova — confirmado por grep que `Login.jsx` não lia `next` antes desta correção), segundo claim recusado (Task 3, step 3).
