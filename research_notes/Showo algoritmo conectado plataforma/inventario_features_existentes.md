# Inventário honesto: sinais já existentes no Showo, desligados entre si

Objetivo deste ficheiro: listar o que já existe no código/BD do Showo (não inventar nada novo) que gera "sinal" sobre o utilizador, e onde esse sinal fica preso num silo em vez de alimentar um algoritmo central. Serve de matéria-prima para ligar às 5 recomendações já feitas (tracker de candidaturas, score/auditoria como diagnóstico grátis, brand kit, diário automático, upsell).

Regras respeitadas (CLAUDE.md / lições aprendidas): nada aqui sugere mexer na lógica do portfolio score, nem expor analytics entre contas. É só mapeamento do que existe.

---

## 1. Sinais que já existem (ficheiro + função/componente + tabela)

| Sinal | Onde está no código | Tabela(s) Supabase | Estado atual |
|---|---|---|---|
| **Portfolio score** | `src/lib/score.js` (`calculateScore`, `calculateDiaryScore`), usado em `src/pages/ProjectPage.jsx` (`toggleScoreHistory`) | `projects` (campos de score), histórico de score (ver migração de score) | Ativo, é o KPI mais usado da app. **Regra do CLAUDE.md: nunca mexer na lógica sem aprovação explícita.** |
| **Diário / journal (manual + automático)** | `src/lib/journal.js`, `src/lib/autoJournal.js` (`logFieldFilled`, `logFieldsFilled`), UI em `src/components/dashboard/JournalDrawer.jsx`, `JournalComposer.jsx`, `src/pages/DiaryCanvas.jsx` | `project_journal_entries` (coluna `kind`: `'manual'` ou `'auto'`) | **Adoção manual quase morta** — confirmado em `docs/licoes-aprendidas.md` [2026-12-03]: só 22 utilizadores em toda a vida do produto escreveram manualmente, 19 desses só uma vez. As entradas que existem (66 de 76 nos últimos 30 dias) são `kind='auto'`, geradas sozinhas pelo `autoJournal.js` quando um campo passa de vazio a preenchido. Ou seja: o sistema já sabe, por entrada automática, QUANDO e O QUÊ cada utilizador preencheu no projeto — é literalmente um feed de atividade pronto a usar, só que hoje só alimenta o diário visual, nada mais. |
| **XP / `award_xp`** | `supabase/migrations/033_xp_and_invite_rpc.sql` (RPC `award_xp(reason)`, whitelist: `mission_complete`=10, `project_created`=20, `score_milestone`=15, `first_login_daily`=5), chamado em `src/pages/ProjectPage.jsx:2190` (`supabase.rpc('award_xp', { p_reason: 'mission_complete' })`) | `profiles.total_xp` | **Puro contador, sem nenhum gate visível.** `total_xp` sobe mas não encontrei nenhum sítio no código que o leia para desbloquear algo (não há "nível", não há feature premium ligada a XP). As "missões" em `ProjectPage.jsx` (linhas ~536-548: "Score 60+", "Portfólio" = 3 projetos, "Partilhado", "Primeiro projeto", "Perfil completo") são só uma lista estática de cartões de progresso, não um sistema de regras reaproveitável. |
| **Candidaturas / Vagas (tracker já existe!)** | `src/pages/Vagas.jsx` (1012 linhas) — já tem tabela `candidaturas` com `status` (`pendente`, `aceite`, `recusada`), `vaga_invites`, `matchScore()` (compatibilidade skills aluno vs. skills da vaga, % match), limites de candidaturas por plano (`applicationsLimit`/`applicationsRemaining`) | `candidaturas` (`id, vaga_id, recruiter_id/user_id, message, status, created_at`), `vagas`, `vaga_invites` | Isto **já é o "tracker de candidaturas" que a recomendação propõe construir — só que já existe**, orientado a vagas de estágio/emprego publicadas na própria plataforma (B2B-ish, recrutadores + alunos), não a candidaturas externas que o utilizador faça fora da Showo. O `matchScore()` já calcula compatibilidade skills↔vaga, mas não cruza com o portfolio score nem com o conteúdo dos projetos. |
| **Pipeline (comercial, não confundir)** | `src/pages/Pipeline.jsx` (371 linhas) | — | É o pipeline comercial de outreach a professores (canal B2B2C, **parado desde 2026-10-26** segundo CLAUDE.md). Não é sinal de utilizador, é ferramenta interna de vendas. Não misturar com `candidaturas`. |
| **Feedback de professor** | `src/pages/Feedback.jsx`, `src/components/FeedbackReplyModal.jsx`, migração `037_teacher_feedback_resolve_and_class_mgmt.sql`, `262_feedback_admin_reply.sql` | `teacher_feedback` | Canal B2B2C parado, mas a tabela/lógica de "comentário ligado a um projeto, com resolução e reply" continua a existir e é um padrão de dados reaproveitável (comentário + estado resolvido/não resolvido), mesmo que não se reative outreach a escolas. |
| **Notificações** | `supabase/migrations/029_notifications_rpc.sql` (RPC `create_notification`), consumido em `src/components/Navbar.jsx`, `src/pages/Dashboard.jsx`, `src/pages/StudentDashboard.jsx`, `src/pages/ProjectPage.jsx` | `notifications` | Tipos aceites pela RPC, hoje: `MISSION_COMPLETE`, `SCORE_MILESTONE`, `TEACHER_FEEDBACK` (self só, exceto teacher_feedback). **Não há nenhum tipo de notificação ligado a diário, XP, candidaturas ou ambassador.** O sistema é genérico e já serve de "entrega" para qualquer sinal novo, mas hoje só recebe 3 gatilhos. |
| **Ambassador / referral** | `src/pages/Settings.jsx` (separador "embaixador", `get_ambassador_stats`), `src/pages/Admin.jsx` (gestão admin), `src/pages/Register.jsx` (claim do código no registo), migração `077_ambassador_system.sql`, `194_ambassador_stripe_promo_code.sql` | `ambassadors` | Sistema de referral com código próprio e % de desconto Stripe. Totalmente isolado: não cruza com score, diário, XP ou vagas — é só "quantas pessoas trouxeste".
| **Identidade visual / "brand kit"** | `src/components/project/ProjectPageParts.jsx` — painel "Identidade Visual" (cor do título, fundo, capa, tipografia), grava em `projects.preview_style` | `projects.preview_style` (JSON) | Já existe e já é usado (13,1% dos projetos segundo lição de 2026-11-19), mas é configurado **por projeto**, não por conta/pessoa — ou seja, não existe hoje um "brand kit" ao nível do utilizador que se aplique a todos os projetos dele de uma vez. Isto é relevante para a recomendação de "limites de identidade estilo brand kit": a infraestrutura de guardar fonte/cor/tipografia já existe, só está ao nível errado (projeto, não conta). |
| **Auditoria de portfólio (diagnóstico grátis)** | Por tarefas já concluídas nesta sessão (ver lista de tasks): tabela `portfolio_audits`, edge functions `submit-portfolio-audit` / `get-portfolio-audit`, página `/auditoria-portfolio` | `portfolio_audits` | Já implementado como lead magnet separado. Vale confirmar se este fluxo já escreve para `profiles`/`projects` de forma a alimentar o resto do sistema, ou se fica só como funil de entrada isolado (não explorei a fundo este ponto nesta sessão — ficheiro a confirmar). |

---

## 2. Onde o sinal fica preso num silo (ligações que não existem hoje)

1. **O diário automático (`autoJournal.js`) não alimenta nada fora do diário.** Cada entrada `kind='auto'` é, na prática, um evento de "o utilizador avançou X no projeto Y, na data Z" — exatamente o tipo de sinal que um algoritmo de recomendação central precisaria (para disparar nudges, sugerir próximo passo, etc.). Hoje só é lido pelo componente visual do diário e por `generate-report` (relatório de PAP). Não dispara notificação, não atualiza XP, não entra em nenhum cálculo de "quão ativo está este utilizador".

2. **XP não desbloqueia nada e não é lido por nenhuma outra feature.** `total_xp` sobe silenciosamente. Não há nível, não há badge visível fora do painel de missões estático em `ProjectPage.jsx`, não há cruzamento com upsell (ex: "chegaste a X XP, desbloqueia Y"). É um contador morto a nível de produto, vivo só a nível de BD.

3. **O score não dispara notificações automaticamente fora de `SCORE_MILESTONE` manual.** O tipo de notificação existe no RPC, mas confirmar se há de facto algum trigger automático a chamá-lo quando o score sobe, ou se depende de o próprio cliente chamar a RPC manualmente (como acontece com `award_xp` em `ProjectPage.jsx:2190`, chamado explicitamente pelo frontend, não por trigger de BD). Se for o segundo caso, é mais um sinal "passivo", que só dispara se o código do frontend decidir chamá-lo naquele momento exato — frágil e disperso pelo código, em vez de centralizado.

4. **`candidaturas`/Vagas não cruza com o portfolio score nem com o diário.** O `matchScore()` em `Vagas.jsx` só compara skills declaradas (texto livre) com skills da vaga — nunca olha para o score do projeto, para a frequência de atualização (diário), nem para a "identidade visual" montada. Um recrutador vê % de match de skills, não vê nada sobre a qualidade/atividade real do portfólio candidato.

5. **Ambassador/referral é uma ilha own.** Não há ligação entre "quantas pessoas trouxeste" e nenhum outro sinal (score, XP, diário). Não é meu foco criticar isto, só regista-se que está totalmente desconectado.

6. **"Identidade visual" (brand kit) é por projeto, não por conta.** Quem tem 3 projetos pode ter 3 identidades visuais diferentes e nada no sistema sabe disso nem sugere consistência entre eles.

7. **Teacher feedback é canal morto (B2B2C parado) mas a estrutura de dados (comentário + estado resolvido) nunca foi generalizada** para comentários entre pares B2C (ex: feedback de outro utilizador, de um "mentor" via diagnóstico grátis, etc.) — fica também como ilha, só que de um canal já descontinuado por decisão de produto.

---

## 3. Tabelas Supabase relevantes já existentes (para alimentar um algoritmo central sem construir do zero)

- `profiles` — `total_xp`, `plan`, `role`, dados de conta. Já é o hub natural de "quem é o utilizador", mas hoje `total_xp` é o único sinal agregado nela; score e diário vivem à parte.
- `projects` — score (campos usados por `calculateScore`), `preview_style` (identidade visual por projeto).
- `project_journal_entries` — `kind` (`manual`/`auto`), `content`, `created_at`, `project_id`, `user_id`. É a tabela de eventos mais granular e mais rica que já existe; praticamente um log de atividade pronto.
- `notifications` — mecanismo de entrega já existente e genérico, hoje subutilizado (só 3 tipos).
- `candidaturas`, `vagas`, `vaga_invites` — tracker de candidaturas que já existe (a vagas publicadas na Showo), com `status` e `matchScore` de skills.
- `ambassadors` — referral, isolado.
- `teacher_feedback` — canal B2B2C parado, mas padrão de dados (comentário + resolução) reaproveitável.
- `portfolio_audits` — se confirmado, diagnóstico grátis já implementado como entrada separada.

---

## Nota sobre honestidade dos números

Os números de adoção citados acima (diário manual: 22 utilizadores, 19 deles uma vez só) vêm das lições já registadas em `docs/licoes-aprendidas.md`, datadas, não foram reconfirmados por mim nesta sessão contra a BD ao vivo — repito-os porque são a fonte mais recente e específica disponível no próprio repositório, mas convém re-confirmar com uma query direta antes de os usar num relatório final com peso de decisão.

Não cheguei a confirmar em detalhe o fluxo de `portfolio_audits` / `/auditoria-portfolio` (edge functions `submit-portfolio-audit`, `get-portfolio-audit`) — fica como ponto em aberto para quem avançar com o relatório final, para saber se esse funil já escreve nalguma tabela central ou se é mesmo isolado.
