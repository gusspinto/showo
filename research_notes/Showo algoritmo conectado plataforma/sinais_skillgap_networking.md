# Skill-gap, networking/referral e market-intelligence signals em career-tech

## Skill-gap analysis ligada a vagas reais: produtos que mostram um gap concreto (não só % de match) e recomendam uma correção

### Takeaway
Existem vários produtos (Teal, Careerflow, Jobscan, e protótipos académicos/indie como Berkeley AI Career Adviser, GapMap, projects2jobs AI, Provieo) que comparam currículo vs. descrição de vaga e devolvem lista de skills em falta, não só um score. Mas fechar o ciclo até "constrói este projeto para provar a skill X" é raro em produtos mainstream — existe sobretudo em ferramentas indie/hackathon muito recentes, não em players estabelecidos.

### Cited Findings
- Teal tem a ferramenta "Resume Job Description Match" que dá um score 0-100% comparando currículo com uma vaga específica; a análise de gap aprofundada ("Gap Analysis") está atrás do plano pago Teal+ (~$29/mês, segundo um comparativo de terceiros) — [Teal](https://tealhq.com/tool/resume-job-description-match), [Jobscan vs Teal](https://jobscan.co/blog/jobscan-vs-teal/)
- Careerflow "Skill Match" devolve a % de match, lista as skills específicas em falta, e sugere quais keywords adicionar ao currículo — [Careerflow Skill Match](https://careerflow.ai/skill-match)
- Jobscan calcula a taxa de match 0-100% com 4 critérios ponderados (hard skills tem o maior peso, depois educação, título do cargo, soft skills) — [Jobscan blog](https://jobscan.co/blog/jobscan-vs-teal/)
- O projeto académico "AI Career Adviser" (Berkeley iSchool) usa extração de skills do currículo + embeddings SkillBERT + LLM para comparar com skills exigidas pelo cargo, e gera recomendações via RAG — [Berkeley iSchool](https://www.ischool.berkeley.edu/projects/2025/ai-career-adviser)
- "GapMap" (projeto de hackathon, Devpost) promete-se como ferramenta para "bridge the skills gap to your dream job" — [Devpost GapMap](https://devpost.com/software/gapmap-bridge-the-skills-gap-to-your-dream-job)
- "projects2jobs AI" oferece recomendações de projetos geradas por IA, adaptadas a gaps de skills específicos, com instruções passo a passo e estimativas de tempo — [Peerlist](https://peerlist.io/noahgrahamdev/project/projects2jobs-ai)
- "Provieo" pega numa descrição de vaga e gera ideias de projeto alinhadas com essa vaga, guiando a construção de um projeto real com deploy numa URL ao vivo em cerca de uma hora — [Peerlist](https://peerlist.io/hdavner/project/provieo)
- Um artigo académico (arXiv 2404.10876) argumenta que sistemas de recomendação de cursos "precisam de considerar o mercado de trabalho" — hoje há desalinhamento comum entre o que os cursos recomendados ensinam e o que o mercado exige — [arXiv 2404.10876](https://arxiv.org/html/2404.10876v1)
- Dataquest argumenta que o projeto de portfólio mais forte não é só "construir", é mostrar que a pessoa sabe avaliar onde o seu próprio sistema falha; recomenda escolher um projeto ligeiramente acima do nível atual de competência — [Dataquest](https://www.dataquest.io/blog/ai-projects/)
- Claims de precisão citados por fornecedores (ex: 95% de confiança da Resumly, 95% de precisão de um paper IRJET) não vêm acompanhados de metodologia publicada verificável — [Resumly](https://resumly.ai/blog/use-ai-to-identify-skill-gaps-and-recommend-upskilling-courses)

### Inferences
- O padrão "score de match genérico" já está comoditizado (Teal, Jobscan, Careerflow fazem basicamente o mesmo); o espaço ainda pouco ocupado por players estabelecidos é o fecho do ciclo "gap → ação concreta de portfólio", que hoje só aparece em ferramentas pequenas/indie, não em produtos com tração validada.
- Para o Showo, que já é uma plataforma de portfólio (não um ATS), isto é uma vantagem estrutural: a maioria destes concorrentes tem de mandar o utilizador "sair" para construir algo (curso externo, projeto pessoal); o Showo já é o sítio onde esse projeto seria construído e publicado.

### Gaps
- Não encontrei dados independentes (fora de marketing de fornecedor) sobre se utilizadores reais usam ou ignoram a funcionalidade de gap analysis — nenhuma fonte com métricas de adoção/retenção específicas desta feature.
- Não confirmei se Teal/Careerflow ligam explicitamente o gap a uma recomendação de "constrói X", apenas a cursos/keywords.

## Warm-intro / referral / networking signals: produtos que ajudam a encontrar introduções quentes, e como obtêm o sinal

### Takeaway
Há um conjunto real, mas nichado e recente (muitos lançamentos em Product Hunt, sem tração comprovada), de ferramentas que cruzam uma vaga com a rede LinkedIn/email do utilizador para encontrar quem pode fazer a introdução ou o referral; a fonte do sinal é quase sempre LinkedIn (conexões/mútuos) e, nalguns casos, Gmail. Estatísticas de referral (fora destas ferramentas) mostram que o canal "quem conhece alguém" tem taxas de conversão muito superiores a candidaturas frias.

### Cited Findings
- "Sidedoor" (lançamento Product Hunt) aceita uma vaga colada e procura pessoas na rede do utilizador que podem dar referral; liga-se a Gmail, LinkedIn e outras contas — [Product Hunt / Sidedoor](https://producthunt.com/products/sidedoor-2)
- "Job Interview Booster" (Product Hunt) recebe o URL de uma vaga do LinkedIn, prevê prováveis hiring managers, e ordena as conexões mútuas do utilizador que poderiam sinalizar o currículo a essa pessoa — [Product Hunt](https://www.producthunt.com/posts/warmintro)
- "Happenstance" tem uma funcionalidade "Who do I know at [empresa]?" de busca de referral, e afirma ser certificada SOC 2; a sua página argumenta que referrals/warm intros são o caminho mais fiável para entrar numa empresa — [Happenstance](https://happenstance.ai/referral/linkedin)
- "Hermes Warm Intros" é uma extensão Chrome que sugere uma mensagem pré-preenchida para enviar a uma conexão LinkedIn sobre uma vaga específica — [Chrome Web Store](https://chromewebstore.google.com/detail/hermes-warm-intros-extens/bgjdlgmiabfgkdcpkomfpejcddaccdlm)
- "LeadDelta Warm Intro AI" (focado em vendas, não emprego) ordena conectores por força do laço e redige o pedido de introdução para o utilizador editar — [LeadDelta](https://leaddelta.com/product/warm-intro-ai)
- Dados da Lever (estudo mais antigo, sem ano confirmado na pesquisa): referrals convertem a 1 em 16 contratados, vs. média geral de 1 em 100 candidatos — [SHRM citando Lever](https://www.shrm.org/resourcesandtools/hr-topics/talent-acquisition/pages/lever-study-candidates-hired.aspx)
- Estudo da plataforma ERIN (dados de utilizadores 2024, mais de 1,1 milhões de referrals): 1 em 10 referrals resulta em contratação em empresas enterprise; do funil, de 10 candidatos notificados por referral, 8 respondem, 6 candidatam-se, 4 são entrevistados, 1 é contratado — [HR Dive](https://hrdive.com/news/why-employee-referral-success-rates-continue-to-impress/427587)
- Zippia (agregador, dados reportados como de 2022): referrals representam 30-50% das contratações — [Zippia](https://www.zippia.com/advice/employee-referral-statistics/)
- Estudo da EmployeeReferrals.com (mais de 50 empresas): contratados por referral ficam 70% mais tempo na empresa do que não-referrals; Zippia reporta também que o processo de contratação pode encurtar de 42 para 29 dias com referral — [Zippia](https://www.zippia.com/advice/employee-referral-statistics/)
- SHRM (inquérito de 2015): em média 36% das contratações por referral vieram de programas que incluíam a rede alargada (não só empregados atuais) — [SHRM](https://www.shrm.org/ResourcesAndTools/hr-topics/talent-acquisition/Pages/Expanding-Employee-Referral-Networks.aspx)

### Inferences
- Nenhuma destas ferramentas de warm-intro parece construída sobre uma plataforma de portfólio — todas partem de LinkedIn/email como fonte de rede, nunca de uma rede "quem viu o teu portfólio" ou "quem colaborou contigo num projeto". Isto é espaço em aberto: o Showo tem dados próprios de colaboração em projeto (`project_collaborators`) e de quem viu/interagiu com um portfólio, que nenhuma destas ferramentas tem.
- O sinal "referral" tem efeito estatístico forte e bem documentado (conversão, retenção, velocidade), o que justifica investir nisto mesmo com poucos dados sobre a eficácia das ferramentas de IA especificamente — a força do canal em si (referral humano) está bem estabelecida, a parte "IA encontra a pessoa certa" é que é nova e não validada.

### Gaps
- Não encontrei nenhum dado de terceiros (reviews independentes, estudos de caso) sobre taxa de sucesso real destas ferramentas de warm-intro por IA (Sidedoor, Happenstance, etc.) — só páginas de produto/lançamento.
- Não confirmei como a Happenstance ou outras obtêm o grafo social tecnicamente (API oficial do LinkedIn vs. scraping) — matéria sensível que precisaria de mais investigação se o Showo for implementar algo semelhante.

## Alumni/peer-cohort data em plataformas de carreira: é um sinal distinto e subutilizado?

### Takeaway
Plataformas de alumni de universidades (Berklee Connect, BU Connects, NYU Stern Network, Columbia Mailman Connect, GW Career Connect, CMU CMUniverse) mostram que o sinal "pessoas parecidas comigo (mesma escola/curso) conseguiram entrar nesta empresa/função" gera engagement real, mas são sistemas fechados por instituição, nunca abertos a toda a gente como o Showo seria (B2C puro).

### Cited Findings
- Berklee Connect é descrito como rede e conjunto de ferramentas de carreira para todos os estudantes, alumni, docentes e staff; um caso reportado é de um alumni cuja conexão o levou a ser contratado numa casa de pós-produção áudio em Los Angeles — [Berklee](https://www.berklee.edu/news/berklee-connect-unlocks-power-global-network)
- BU Connects (plataforma de mentoria/networking): um estudante relatou que alumni nesta plataforma eram mais acessíveis e dispostos a ajudar do que noutros sites de networking/emprego; outro caso descreve um estudante que encontrou um alumni com o mesmo grau, contratado para a mesma posição poucos anos depois de se formar — [BU](https://www.bu.edu/articles/2021/bu-connects-networking-platform-connects-students-with-mentor)
- NYU Stern Network (lançada em maio de 2020) tinha cerca de 13.400 utilizadores (estudantes, alumni, docentes) um ano depois; um alumni relatou ter tido conversas com cerca de 15 pessoas na plataforma, uma das quais levou a uma mudança de carreira — [NYU Stern](https://www.stern.nyu.edu/portal-partners/alumni/alumni-news-profiles/news/stern-network-takes.md)
- Columbia Mailman Connect distingue-se de redes genéricas por listar só alumni que se voluntariaram para ajudar a comunidade da escola — [Columbia](https://www.publichealth.columbia.edu/news/networking-platform-connects-student-job-seekers-alumni)
- GW Career Connect permite a estudantes procurar orientação de carreira de alumni voluntários, inclui quadro de vagas e mais de 20 comunidades de indústria/afinidade — [GW](https://alumni.gwu.edu/student-alumni-connections)
- CMU CMUniverse emparelha estudantes e alumni com pesquisa/filtros robustos, cobrindo todas as indústrias e geografias — [CMU](https://www.cmu.edu/engage/about-us/news/alumni/cmuniverse.html)

### Inferences
- Todos estes exemplos são fechados por instituição (só alumni de uma escola específica) — o Showo, decidido como B2C puro sem canal escolar, não pode replicar isto da mesma forma (não tem uma "escola" fixa como denominador). Mas pode replicar o PADRÃO do sinal de forma diferente: em vez de "da tua escola", usar "pessoas com o teu perfil de competências/projetos no Showo" como coorte de comparação ("X pessoas com projetos parecidos ao teu conseguiram entrevista/foram contratadas em Y").
- O valor percebido destas redes vem claramente da especificidade do grupo de referência (mesma escola, mesmo curso, intervalo de anos próximo), não de dados genéricos de mercado de trabalho — isto é consistente com a tese de que "peer-cohort" é um sinal diferenciado, mas a evidência aqui é toda anedótica/promocional de páginas institucionais, nunca estudo quantitativo comparando a eficácia deste sinal vs. dados de mercado genéricos.

### Gaps
- Não encontrei nenhum estudo quantitativo (fora do anedótico institucional) que compare diretamente a eficácia do sinal "alumni/peer cohort" vs. dados de mercado genéricos (ex: Glassdoor, LinkedIn) para efeitos de conseguir entrevista/emprego.
- Não encontrei nenhuma plataforma de alumni que exponha publicamente taxas de contratação atribuíveis à rede (todas as fontes são casos individuais ou números de adoção/uso).

## "Likelihood of response" / "best time to apply" preditivo por padrão de contratação de empresa: existe, e quão validado é?

### Takeaway
Existem várias ferramentas e artigos de blog que afirmam prever o "melhor momento" para candidatar com base em padrões agregados, mas quase todas as fontes são marketing de fornecedor sem metodologia publicada; os números citados são inconsistentes entre si, e nenhuma fonte independente confirma os claims de IA específicos.

### Cited Findings
- tryapt.ai reporta uma taxa de entrevista de 13% para candidaturas submetidas de manhã cedo vs. cerca de 3% depois das 16h — sem metodologia detalhada visível na pesquisa — [tryapt.ai](https://tryapt.ai/blog/best-time-apply-for-jobs-day-hour)
- Terça-feira é o dia mais citado como melhor para candidatar, apoiado por uma estatística da SmartRecruiters de que 58% das vagas são publicadas entre segunda e quarta, com pico à terça — citado em [bestjobsearchapps.com](https://bestjobsearchapps.com/articles/en/best-time-to-apply-for-a-job-in-2026-databacked-strategies-for-3x-more-interviews)
- Fontes discordam sobre a janela horária exata: uma sugere terças de manhã (6h-10h ou 10h-11h EST), outra indica 10h-13h ET com base em dados próprios de um fornecedor — contradição não resolvida entre fontes
- Taxas de resposta por plataforma citadas (atribuídas à Upplai, não verificadas na fonte original): Indeed 20-25%, LinkedIn 3-13%, sites próprios 2-5% — [bestjobsearchapps.com](https://bestjobsearchapps.com/articles/en/best-time-to-send-job-applications-in-2026-ai-tools-vs-headhunters-for-getting-hired-faster)
- Resumly afirma que "algumas plataformas avançadas" conseguem sugerir janelas de 15 minutos com base em padrões de atividade de recrutadores, mas sem revelar método — [Resumly](https://resumly.ai/blog/how-to-use-ai-to-identify-best-times-to-apply)
- Scale.jobs cita um testemunho de cliente de "3x melhor taxa de resposta" com timing ótimo vs. timing aleatório, sem metodologia divulgada — [Scale.jobs](https://scale.jobs/best-time-to-apply)

### Inferences
- Esta categoria inteira tem sinais fortes de ser mais hype de marketing do que ciência validada: números díspares, sem metodologia partilhada, e repetição das mesmas afirmações por múltiplos sites que parecem ser a mesma rede de blogs afiliados (bestjobsearchapps.com tem dezenas de artigos quase idênticos sobre o mesmo tópico).
- Para o Showo, isto é uma categoria a evitar implementar com confiança alta — se alguma vez se construir algo do género "melhor altura para aplicar", deve ser apresentado como heurística simples (ex: dias úteis de manhã) e nunca como previsão de IA validada, dado que não há evidência sólida que sustente afirmações mais fortes.

### Gaps
- Não encontrei nenhum estudo académico ou dataset aberto que valide de forma independente qualquer afirmação de "melhor hora/dia para candidatar" — toda a evidência encontrada é de blogs de marketing de produtos de candidatura a emprego.
- Não encontrei nenhum produto que personalize a previsão por padrão de contratação de uma empresa específica (ex: "esta empresa responde mais rápido a candidaturas de terça") — só heurísticas genéricas de mercado, nunca por empresa.
