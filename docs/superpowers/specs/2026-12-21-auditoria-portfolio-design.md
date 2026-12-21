# Auditoria de Portfolio por IA — lead magnet novo

## Intenção e porquê

O lead magnet atual (`/portfolio-checklist`, "7 erros que fecham o teu portefólio") está em produção desde dezembro mas nunca teve tráfego real (zero eventos `lead_magnet_viewed` na base de dados). Ao reavaliar, o formato em si é fraco: uma checklist genérica fala de regras abstratas, não da pessoa que está a ler, e não cria urgência suficiente para universitários e jovens profissionais decidirem agir.

Objetivo de negócio: retomar o funil de vendas parado (meta original de 10 inscrições pagas já passada) com algo que, ao mesmo tempo, (a) seja forte o suficiente para a pessoa sentir que não pode ignorar, e (b) converta de verdade em contas ativas e, mais à frente, em pagamentos — não só em emails numa lista.

## Goals

- Substituir a checklist estática por uma análise pessoal gerada por IA do CV/LinkedIn da pessoa.
- O gate de conversão é em duas etapas, cada uma a ganhar o próximo passo: email primeiro (baixa fricção, começa a análise), conta Showo depois (para ver o resultado).
- A análise aponta o problema (diagnóstico), nunca o resolve por completo — a correção automática fica como gancho claro para o produto pago.
- Manter o mecanismo de escassez/timer que já existe na página atual (reaproveitar CSS/UX já validados).

## Non-goals

- Não construir a correção automática (reescrever secções, gerar texto) nesta entrega — só o diagnóstico. A correção é o próximo passo de upsell, não faz parte deste lead magnet.
- Não usar scraping do LinkedIn por URL (bloqueado pelo próprio LinkedIn). A pessoa cola texto ou faz upload de PDF.
- Não tocar na lógica do portfolio score real. A nota comparativa desta análise usa um critério próprio, novo, pensado só para texto de CV/LinkedIn.
- Não construir CAPTCHA ou verificação anti-bot nesta entrega — só o limite de 1 análise grátis por email.

## Anti-goals (seria falhanço mesmo funcionando tecnicamente)

- Se a análise for tão completa que a pessoa sinta que já resolveu o problema sozinha e não sinta necessidade de criar conta, falhou — mesmo que o código funcione perfeitamente.
- Se o gate de conta vier antes do email (fricção logo à entrada, sem nada investido ainda), falhou o objetivo de manter volume de entrada.

## Constraints

- Nunca mexer na lógica do portfolio score sem aprovação explícita (regra fixa do CLAUDE.md) — a nota comparativa desta feature é um critério separado e novo.
- Testar visualmente antes de dar como concluído (claro/escuro, mobile/desktop, consola sem erros), regra fixa do projeto.
- Trabalho normal vai direto para `dev`, sem PR, exceto se pedido explícito para `main`.
- Custo real por análise (chamada à API Anthropic): limitar a 1 análise grátis por email para não sangrar custo sem conversão.

## Approaches consideradas

- **A — Página nova + critério de pontuação próprio** (escolhida): nova rota, nova edge function com prompt e rubrica dedicados, zero risco sobre código protegido, mais trabalho de implementação.
- **B — Reaproveitar `handleAnalyzeFiles` do onboarding**: menos código novo, mas acopla o lead magnet a um fluxo interno que muda por outras razões.
- **C — Usar o portfolio score real como base da nota**: mais credível, mas mexe em lógica protegida e aplica-a a um contexto (texto de CV) para o qual não foi pensada.

Decisão: A, com um critério de pontuação novo e simples, pensado só para texto de CV/LinkedIn.

## Decisões já tomadas na conversa

1. **Gate em duas etapas:** email primeiro (arranca a análise, mantém volume de entrada), conta Showo depois (necessária para ver o resultado completo). Dito à pessoa antes de pedir o email, sem surpresa.
2. **O que a análise devolve**, 3 pontos concretos, nunca genéricos:
   - A frase mais fraca do perfil, citada diretamente do texto que a pessoa colou (nunca inventada).
   - O que faz um recrutador saltar o perfil nos primeiros 8 segundos.
   - Uma nota comparativa, segundo um critério próprio desta feature (não o portfolio score real).
3. **Fecho da análise:** diz explicitamente que isto é o diagnóstico, não a correção — um portefólio feito no Showo já resolve isto automaticamente. CTA direto para continuar dentro da conta já criada.
4. **Entrada de dados:** colar texto (About + Experience do LinkedIn) ou upload de CV em PDF. Nunca pedir URL do LinkedIn.
5. **Limite:** 1 análise grátis por email, sem CAPTCHA.
6. **Manter** o timer de escassez e a UX de "fila"/verificação que já existe em `PortfolioChecklist.jsx`, adaptados à nova página.

## O que fica por decisão do builder (sem voltar a perguntar)

- Nome exato da rota (`/auditoria-portfolio` é a sugestão, pode mudar por uma razão técnica ou de SEO).
- Texto exato do prompt da IA e da rubrica de pontuação (segue as regras acima: cita a frase real, nunca inventa).
- Estrutura técnica exata da edge function (nome, payload) e de onde fica guardado o resultado da análise (ex: tabela nova, ou campo em `profiles`/projeto).
- Pequenos detalhes de copy que não mudam a lógica (microcópia de botões, mensagens de erro).
