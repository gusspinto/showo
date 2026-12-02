import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

/* ══════════════════════════════════════════════════════════════════════════
   SEQUÊNCIA DE ONBOARDING, ciclo de 14 dias (dia 0 já é o send-welcome-email
   existente, imediato no signup, não repetido aqui).

   verify_jwt = false (confirmado 2026-11-12): o cron chama isto só com
   x-cron-secret, sem Authorization header. Esteve a true por engano algures
   entre 03-11 e 04-11, e isso bloqueou a chamada na própria plataforma
   (401 antes de chegar ao código), parando a sequência inteira para 1597
   pessoas elegíveis durante 9 dias sem ninguém reparar (pg_cron reportava
   "succeeded" na mesma, isso só confirma que o POST foi feito, não que a
   function correu). NUNCA mudar verify_jwt para true nesta function.

   Reescrita depois da reunião com o Maia (mentor, Savvy Growth) de
   2026-10-19: 800 leads novos, conversão baixa. Antes disto a sequência
   tinha só 4/5 passos, sem desconto nem urgência, só educação de feature.
   Pedido explícito: 14 dias, diário, desconto de 50%, urgência crescente
   ("faltam X dias"). Mantém o que já estava validado (dias 1-3, fork
   hasProject/sem projeto, testemunhos reais no dia 3) e acrescenta os
   dias 4 a 14 novos, cada um com um ângulo diferente.

   Só processa profiles com onboarding_sequence_step NOT NULL. A coluna
   fica NULL por omissão para quem já tinha conta antes desta feature (ver
   migração 165), só handle_new_user matricula com step=0. Corre uma vez
   por dia via pg_cron (já configurado, 10h), cada passo espera o número
   de dias correspondente desde created_at antes de disparar.

   step 0  → dia 1  (>=1 dia de conta)
   ...
   step 13 → dia 14 (>=14 dias), último email do ciclo, oferta termina
   step 14 → sequência terminada, nunca mais reprocessado. Quem chega aqui
             sem converter passa a receber só o ciclo contínuo semanal
             (send-weekly-recap e afins), não mais onboarding.

   O código de desconto vem de ONBOARDING_DISCOUNT_CODE (secret do projeto),
   não hardcoded aqui. Confirmar com o Gustavo que o cupão de 50% já
   existe no Stripe com este código antes de ligar isto a leads reais.

   Modo de teste: { test_user_id, force_step } no corpo, igual ao padrão já
   usado no send-weekly-checkin, para conseguir ver cada email a sério
   antes de isto correr contra gente real.
   ══════════════════════════════════════════════════════════════════════════ */

const TOTAL_DAYS = 14

// 75% da base real é "Aluno / A estudar" (847 de 1129, confirmado contra a
// BD), e quem nunca respondeu (18%, NULL) fica tratado como estudante
// também, por decisão explícita: é a aposta mais provável, errar ao
// contrário custaria caro em volume. Só as respostas explícitas distintas
// de "Aluno / A estudar" (freelancer, developer, designer, etc., ~6,5% da
// base) são tratadas como profissionais, para não assumir "júri"/"PAP" em
// quem claramente não tem nenhum dos dois.
function isProfessionalOccupation(occupation: string | null | undefined): boolean {
  return !!occupation && occupation !== 'Aluno / A estudar'
}

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://showo.pt',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const FROM = 'Showo <hello@showo.pt>'
const APP = 'https://showo.pt'

function esc(v: unknown) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

async function signUserId(userId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId))
  return Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// Alias do resolvePlanId em src/lib/plans.js, mantém a mesma regra aqui,
// já que esta função corre no servidor e não pode importar código do
// frontend diretamente. organizationPlan vem de uma query à parte à tabela
// organizations (profiles NÃO tem essa coluna, confirmado ao vivo: a
// primeira versão desta função tentava profiles.organization_plan e dava
// "column does not exist").
const PLAN_ALIASES: Record<string, string> = { build: 'plus', launch: 'pro' }
function resolvePlanId(profile: { role?: string; organization_id?: string; plan?: string }, organizationPlan?: string): string {
  if (profile.role === 'professor') return 'pro'
  if (profile.organization_id) {
    const orgPlan = PLAN_ALIASES[organizationPlan ?? ''] || organizationPlan
    return orgPlan === 'pro' ? 'school_pro' : 'school'
  }
  return PLAN_ALIASES[profile.plan ?? ''] || profile.plan || 'free'
}

function wrapEmail(bodyRows: string, footerNote: string, unsubscribeUrl: string) {
  return `
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#080808" style="background:#080808;">
  <tr>
    <td align="center" bgcolor="#080808" style="background:#080808;padding:48px 24px;font-family:-apple-system,Helvetica,Arial,sans-serif;">
      <table role="presentation" width="440" border="0" cellpadding="0" cellspacing="0" style="max-width:440px;width:100%;text-align:left;">
        <tr><td style="padding:0 0 28px;"><img src="https://showo.pt/icon.png" alt="Showo" width="32" height="32" style="display:block;border:0;" /></td></tr>
        ${bodyRows}
        <tr><td style="font-size:11px;color:#555555;">Showo &middot; <a href="${APP}" style="color:#555555;">showo.pt</a> &middot; ${footerNote} &middot; <a href="${esc(unsubscribeUrl)}" style="color:#555555;">cancelar estes emails</a></td></tr>
      </table>
    </td>
  </tr>
</table>`
}

function row(html: string) {
  return `<tr><td style="padding:0 0 16px;">${html}</td></tr>`
}

function greeting(firstName?: string) {
  return firstName ? row(`<span style="color:#888888;font-size:16px;line-height:1.4;">${esc(firstName)},</span>`) : ''
}

function headline(text: string) {
  return `<tr><td style="padding:0 0 24px;color:#f0f0f0;font-size:28px;line-height:1.25;font-weight:800;letter-spacing:-0.01em;">${text}</td></tr>`
}

function paragraph(text: string, last = false) {
  return `<tr><td style="padding:0 0 ${last ? '32' : '10'}px;color:#888888;font-size:16px;line-height:1.5;">${text}</td></tr>`
}

function cta(href: string, label: string) {
  return `<tr><td style="padding:0 0 24px;"><a href="${href}" style="display:inline-block;background:#2B7EF5;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">${esc(label)}</a></td></tr>`
}

function quote(text: string, author: string) {
  return `<tr><td style="padding:0 0 20px;"><table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td style="border-left:2px solid #2B7EF5;padding-left:16px;color:#cccccc;font-size:15px;line-height:1.6;font-style:italic;">"${text}"<div style="margin-top:8px;color:#888888;font-size:13px;font-style:normal;">${author}</div></td></tr></table></td></tr>`
}

// Faixa de urgência, mesma em todos os dias, mas com dois modos. Quando a
// pessoa tem um projeto com defense_date real no futuro (~15% dos casos,
// confirmado contra a BD), usa-se ESSE prazo: é urgência verdadeira, da
// própria pessoa, não inventada por nós. Nos restantes casos, cai na oferta
// genérica de lançamento. O código ONBOARDING_DISCOUNT_CODE é um promo code
// partilhado no Stripe com expiração própria (a confirmar sempre no
// dashboard do Stripe, não hardcoded aqui), não uma contagem pessoal de 14
// dias. Dizer "acaba amanhã" com base no dia da conta era falso: o código
// continua válido no Stripe depois do email do dia 14 de quem se registou.
function urgencyBand(diaAtual: number, code: string, daysToDefense: number | null) {
  if (daysToDefense !== null) {
    // Forma causal, não só reportar a data: o resultado depende do que a
    // pessoa fizer agora, não é uma contagem decrescente que acontece
    // sozinha. Pedido explícito depois de ver a versão anterior ("a tua
    // defesa é daqui a X dias"), que só reportava um facto sem ligação a
    // uma ação.
    const janela = daysToDefense === 0
      ? 'hoje'
      : daysToDefense === 1
        ? 'amanhã'
        : `nos próximos ${daysToDefense} dias`
    const color = daysToDefense <= 14 ? '#F5493B' : '#2B7EF5'
    return `<tr><td style="padding:0 0 20px;"><table role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td style="background:${color}1a;border:1px solid ${color}40;border-radius:8px;padding:8px 12px;color:${color};font-size:12.5px;font-weight:700;">O que fizeres ${janela} decide como chegas à tua defesa. 50% com o código ${esc(code)} enquanto preparas.</td></tr></table></td></tr>`
  }
  const urgente = diaAtual >= TOTAL_DAYS - 2
  const color = urgente ? '#F5493B' : '#2B7EF5'
  return `<tr><td style="padding:0 0 20px;"><table role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td style="background:${color}1a;border:1px solid ${color}40;border-radius:8px;padding:8px 12px;color:${color};font-size:12.5px;font-weight:700;">Oferta de lançamento até dezembro: 50% com o código ${esc(code)}.</td></tr></table></td></tr>`
}

type Built = { subject: string; html: string }
// 'none' = sem projeto full nenhum. 'incomplete' = tem projeto mas <3
// secções em preview_blocks (ativação, ver CLAUDE.md, ainda não atingida).
// 'complete' = 3+ secções, já cumpriu a definição de ativação.
type ProjectState = 'none' | 'incomplete' | 'complete'
type DayBuilderCtx = {
  firstName?: string
  unsubscribeUrl: string
  hasProject: boolean
  projectState: ProjectState
  code: string
  dia: number
  daysToDefense: number | null
  isProfessional: boolean
}

// Reescrito 2026-11-12: a sequência inteira tinha taxa de clique de
// ~0,17% desde o dia 1 (sem padrão de queda ao longo dos 14 dias, medido
// contra outros tipos de email no sistema que andam entre 0,7% e 1,9%).
// O dia 1 sempre empurrou o código de desconto, mesmo para quem nunca
// tinha criado um projeto, a vender um upgrade pago antes de a pessoa ter
// sequer usado a funcionalidade grátis uma vez. Este teste tira o
// desconto e a faixa de urgência do dia 1 (urgencyBand incluída), fica só
// um pedido direto e honesto para a ação gratuita certa.
function buildDay1({ firstName, unsubscribeUrl, hasProject, projectState }: DayBuilderCtx): Built {
  if (projectState === 'incomplete') {
    const subject = 'O teu projeto ainda não diz muito a quem o vir'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        headline('Já criaste o projeto. Falta mostrar o que fizeste.') +
        paragraph('Quem abrir o link agora só vê uma ou duas partes preenchidas. Falta o resto: o problema que resolveste, as decisões que tomaste, os resultados.') +
        paragraph('Volta e acrescenta mais uma secção. É o suficiente para começar a valer a pena partilhar.', true) +
        cta(`${APP}/dashboard`, 'Acabar o que falta'),
        'Dia 1 de 14',
        unsubscribeUrl,
      ),
    }
  }
  if (!hasProject) {
    const subject = 'O primeiro projeto é só carregar o que já tens'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        headline('Ainda não criaste nada. Leva 2 minutos.') +
        paragraph('Não precisa de estar pronto nem perfeito. Sobe um PDF, um PowerPoint, ou escreve em duas frases o que já fizeste, a IA organiza o resto.', true) +
        cta(`${APP}/novo`, 'Criar o primeiro projeto'),
        'Dia 1 de 14',
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'O teu diário já guarda o que fizeste até agora'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      headline('Da próxima vez, não começas do zero') +
      paragraph('O diário do teu projeto guarda o que já escreveste. Quando voltares, a IA já sabe o contexto, não tens de explicar tudo outra vez.', true) +
      cta(`${APP}/dashboard`, 'Voltar ao projeto'),
      'Dia 1 de 14',
      unsubscribeUrl,
    ),
  }
}

function buildDay2({ firstName, unsubscribeUrl, hasProject, projectState, code, dia, daysToDefense }: DayBuilderCtx): Built {
  if (projectState === 'incomplete') {
    const subject = 'Um recrutador vê rascunho onde tu vês trabalho feito'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('O que separa um rascunho de um portefólio de verdade') +
        paragraph('Não é o design nem a quantidade de texto, é mostrar o processo: o que decidiste, porquê, e o que aprendeste pelo caminho.') +
        paragraph('Volta ao teu projeto e acrescenta essa parte, mesmo que em poucas frases. É isso que faz alguém ficar a ler até ao fim.') +
        paragraph(`${esc(code)} dá 50% no Plus durante os primeiros 6 meses, para quando quiseres mais do que isto.`, true) +
        cta(`${APP}/dashboard`, 'Não ser visto como amador'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  if (!hasProject) {
    const subject = 'O que já tens chega para começar'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('"Não tenho nada digno de mostrar" é a dúvida mais comum') +
        paragraph('PAP a meio, estágio em curso, um projeto pessoal, até trabalho de faculdade. Não precisa de estar pronto nem de ser impressionante, o que interessa é mostrar o processo real, não só o resultado final.') +
        paragraph('Sobe o que já tens e a IA ajuda a organizar isso numa página que faz sentido.') +
        paragraph(`Entretanto, guarda o código ${esc(code)}: dá 50% no Plus durante os primeiros 6 meses, para quando quiseres mais.`, true) +
        cta(`${APP}/novo`, 'Mostrar isto agora'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'Os teus commits já são a tua história, falta só ligá-los'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('O teu GitHub também pode contar a história') +
      paragraph('Liga o repositório e os commits entram sozinhos no diário do projeto, ao lado das tuas notas.') +
      paragraph('Quando o portfólio estiver pronto, publicas direto no LinkedIn, sem exportar nada à mão.') +
      paragraph(`Já agora, o código ${esc(code)} dá 50% no Plus durante os primeiros 6 meses.`, true) +
      cta(`${APP}/dashboard`, 'Ligar o GitHub já'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay3({ firstName, unsubscribeUrl, hasProject, projectState, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'Rafael e Rita não inventaram isto por nós'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Não vamos inventar números só para parecer impressionante') +
      paragraph('Preferimos mostrar o que quem já usa o Showo disse, com o nome deles:') +
      quote('Para alguém que fez PAP e queria usá-la para exposição, esta app é um gamechanger para estudantes na mesma situação.', 'Rafael Matos, Estudante de Engenharia Informática da Universidade de Aveiro') +
      quote('Na minha opinião, um dos pontos mais fortes da plataforma é a Defesa. A organização e preparação torna tudo mais interativo e envolvente.', 'Rita Sousa, Estudante na Escola Profissional Bento de Jesus Caraça') +
      paragraph(`Se quiseres resultados assim, o código ${esc(code)} dá 50% no Plus durante os primeiros 6 meses.`, true) +
      (projectState === 'incomplete' ? cta(`${APP}/dashboard`, 'Dar ao meu projeto esse resultado') : hasProject ? cta(`${APP}/dashboard`, 'Ter o mesmo resultado') : cta(`${APP}/novo`, 'Testar isto agora')),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay4({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'A falha que o júri não devia encontrar primeiro'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Há sempre um detalhe que só se vê a tempo de o corrigir') +
      paragraph('Imagina apresentares o projeto e ninguém encontrar a falha que tu já tinhas resolvido semanas antes. É a diferença entre seres apanhado de surpresa ou chegar preparado.') +
      paragraph(`No Plus, a análise de IA está sempre disponível, não só uma vez por mês. Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Encontrar a falha antes do júri a encontrar'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay5({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'Um recrutador nota quando um projeto não para de crescer'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Há quem mostre um projeto. Tu mostras um percurso.') +
      paragraph('Toda a segunda, o recap do Plus transforma o que fizeste num post pronto. Quando um recrutador compara candidatos, um projeto parado e um que cresce toda a semana não pesam o mesmo.') +
      paragraph(`Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Mostrar que isto está vivo'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay6({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'Aquele momento em que não sabes a quem perguntar'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('É sempre a meio da noite que a dúvida aparece') +
      paragraph('A pergunta que te prende o projeto não escolhe hora, e normalmente não é nos primeiros dias que aparece. No Plus, o Coach IA está lá nesse momento, não só enquanto ainda tens mensagens sobrando.') +
      paragraph(`Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Ter resposta a qualquer hora'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay7({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'Falta menos do que pensas para isto ficar pronto'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('A paz de decidir agora, não daqui a um mês') +
      paragraph('Se já sabes que vais usar o Showo a sério, decidir agora poupa-te a dúvida de "será que ainda vale a pena" lá mais para a frente.') +
      paragraph(`Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Decidir antes que a cabeça arrefeça'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay8({ firstName, unsubscribeUrl, code, dia, daysToDefense, isProfessional }: DayBuilderCtx): Built {
  if (isProfessional) {
    const subject = 'Um portefólio que trabalha por ti enquanto fazes outra coisa'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('Alguém vai decidir confiar em ti antes de sequer falares') +
        paragraph('Um cliente, um recrutador, um colega, decide muito antes da primeira reunião, só a partir do que encontra sobre ti online. Um perfil organizado faz essa decisão a teu favor, sem teres de estar presente.') +
        paragraph(`Com ${esc(code)}: 4,49€/mês no Plus, durante 6 meses.`, true) +
        cta(`${APP}/pricing`, 'Ser o escolhido'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'Achas que o primeiro emprego vai ser por acaso?'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Alguém vai ser visto primeiro. Porque não tu?') +
      paragraph('Há vagas reais de estágio e primeiro emprego dentro do Showo, com candidatura direta a partir do teu perfil. Quem está lá dentro candidata-se antes de a vaga aparecer em todo o lado.') +
      paragraph(`Com ${esc(code)}: 4,49€/mês no Plus, durante 6 meses.`, true) +
      cta(`${APP}/vagas`, 'Garantir esta vaga'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay9({ firstName, unsubscribeUrl, code, dia, daysToDefense, isProfessional }: DayBuilderCtx): Built {
  if (isProfessional) {
    const subject = 'O que custa mais, isto ou chegar lá sem nada pronto?'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('Compara o que custa, não o que parece custar') +
        paragraph('0,15€ por dia é o preço do Plus. O preço de chegares a uma oportunidade sem nada pronto para mostrar, esse não se paga em dinheiro.') +
        paragraph(`Com ${esc(code)}, o Plus fica a 4,49€/mês durante 6 meses.`, true) +
        cta(`${APP}/pricing`, 'Não chegar sem nada pronto'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'O que custa mais, isto ou chegar lá sem preparação?'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Compara o que custa, não o que parece custar') +
      paragraph('0,15€ por dia é o preço do Plus. O preço de chegar à defesa, à entrevista ou à entrega sem teres aproveitado o tempo todo, esse não se paga em dinheiro.') +
      paragraph(`Com ${esc(code)}, o Plus fica a 4,49€/mês durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Não chegar sem preparação'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay10({ firstName, unsubscribeUrl, code, dia, daysToDefense, isProfessional }: DayBuilderCtx): Built {
  if (isProfessional) {
    const subject = 'O silêncio depois de uma pergunta para a qual não tinhas resposta'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('Esse segundo de silêncio não precisa de acontecer') +
        paragraph('O Showo gera as perguntas prováveis a partir do teu diário real, com respostas já pensadas antes de entrares na sala. A diferença entre hesitar e responder sem pestanejar decide-se antes da entrevista, não durante.') +
        paragraph(`Feature do Plus. Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
        cta(`${APP}/pricing`, 'Responder sem hesitar'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'O silêncio depois de uma pergunta do júri para a qual não tinhas resposta'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Esse segundo de silêncio não precisa de acontecer') +
      paragraph('O Showo gera as perguntas prováveis do júri a partir do teu diário real, com respostas já pensadas antes de entrares na sala. A diferença entre hesitar e responder sem pestanejar decide-se antes da defesa, não durante.') +
      paragraph(`Feature do Plus. Com ${esc(code)}: 4,49€/mês, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Responder sem hesitar'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay11({ firstName, unsubscribeUrl, code, dia, daysToDefense, isProfessional }: DayBuilderCtx): Built {
  if (isProfessional) {
    const subject = 'Tens 8 segundos antes de alguém decidir'
    return {
      subject,
      html: wrapEmail(
        greeting(firstName) +
        urgencyBand(dia, code, daysToDefense) +
        headline('O tempo que alguém olha para um perfil é curto. Conta.') +
        paragraph(`Um link que mostra meses de consistência num olhar, não um PDF que ninguém abre até ao fim. Com ${esc(code)}: 4,49€/mês no Plus, durante 6 meses.`, true) +
        cta(`${APP}/pricing`, 'Ser impossível de esquecer'),
        `Dia ${dia} de ${TOTAL_DAYS}`,
        unsubscribeUrl,
      ),
    }
  }
  const subject = 'Tens 8 segundos antes de um recrutador decidir'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('O tempo que um recrutador olha para um perfil é curto. Conta.') +
      quote('Era esta a ferramenta que me faltava para os meus estudos. Bastante alinhado com as necessidades dos alunos.', 'Maria Eduarda, Estudante da Computação e Engenharia de Software, Natixis') +
      paragraph(`Um link que mostra meses de consistência num olhar, não um PDF que ninguém abre até ao fim. Com ${esc(code)}: 4,49€/mês no Plus, durante 6 meses.`, true) +
      cta(`${APP}/pricing`, 'Ser impossível de esquecer'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay12({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'A dúvida que tens agora, tinha-la há 2 semanas?'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('Ainda estás a pensar?') +
      paragraph(`${esc(code)} dá 4,49€/mês durante 6 meses no Plus.`) +
      paragraph('Se estavas à espera do momento certo, é este.', true) +
      cta(`${APP}/pricing`, 'Usar os 4,49€/mês agora'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay13({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'Amanhã isto já não existe'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('É agora ou nunca mais vais ter esta cabeça fresca') +
      paragraph(`Amanhã fecha este ciclo. Com ${esc(code)}, o Plus fica a 4,49€/mês nos primeiros 6 meses, aproveita enquanto ainda estás a pensar nisto.`, true) +
      cta(`${APP}/pricing`, 'Fechar isto antes de amanhã'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

function buildDay14({ firstName, unsubscribeUrl, code, dia, daysToDefense }: DayBuilderCtx): Built {
  const subject = 'O código expira hoje'
  return {
    subject,
    html: wrapEmail(
      greeting(firstName) +
      urgencyBand(dia, code, daysToDefense) +
      headline('O código ainda está quentinho, aproveita agora') +
      paragraph(`${esc(code)} dá 4,49€/mês nos primeiros 6 meses do Plus. Não é o fim de nada, és só tu a decidir se queres levar isto a sério a partir de hoje.`, true) +
      cta(`${APP}/pricing`, 'Usar antes da meia-noite'),
      `Dia ${dia} de ${TOTAL_DAYS}`,
      unsubscribeUrl,
    ),
  }
}

const DAY_BUILDERS: Array<(ctx: DayBuilderCtx) => Built> = [
  buildDay1, buildDay2, buildDay3, buildDay4, buildDay5, buildDay6, buildDay7,
  buildDay8, buildDay9, buildDay10, buildDay11, buildDay12, buildDay13, buildDay14,
]

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const cronSecret = Deno.env.get('CRON_SECRET')
    const provided = req.headers.get('x-cron-secret')
    if (!cronSecret || provided !== cronSecret) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: corsHeaders })
    }

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) throw new Error('RESEND_API_KEY not configured')

    // Confirmar com o Gustavo que este código existe mesmo no Stripe como
    // cupão de 50% antes de ligar isto a leads reais. Sem o secret
    // configurado, a função recusa-se a correr (falha alto, não manda
    // emails prometendo um desconto que pode não existir).
    const discountCode = Deno.env.get('ONBOARDING_DISCOUNT_CODE')
    if (!discountCode) throw new Error('ONBOARDING_DISCOUNT_CODE not configured')

    let testUserId: string | null = null
    let forceStep: number | null = null
    try {
      const body = await req.json()
      if (typeof body?.test_user_id === 'string') testUserId = body.test_user_id
      if (typeof body?.force_step === 'number') forceStep = body.force_step
    } catch { /* corpo vazio é normal na chamada do cron */ }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // 2026-11-12: descoberto ao vivo um crash 546 (WORKER_RESOURCE_LIMIT) a
    // meio do loop, com 1538 pessoas devidas num só dia (backlog de 9 dias
    // por causa de um verify_jwt mal configurado). Mesmo padrão do
    // send-campaign-storm (ver docs/licoes-aprendidas.md): sem lock, uma
    // segunda chamada (manual ou um re-fire do cron) podia correr por cima
    // de uma execução ainda viva e duplicar envios. Lock + heartbeat
    // (function_locks, migração 252/253) e um limite por corrida resolvem
    // os dois problemas: nunca duas execuções em paralelo, e cada corrida
    // fica curta e previsível, processando o resto no dia seguinte sem
    // repetir ninguém (o passo de quem já foi processado já avançou).
    if (!testUserId) {
      const { data: lockAcquired } = await supabase.rpc('try_acquire_function_lock', {
        p_name: 'send-onboarding-sequence',
        p_stale_minutes: 8,
      })
      if (!lockAcquired) {
        return new Response(JSON.stringify({ ok: true, skipped_reason: 'already_running' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    try {
      return await run()
    } finally {
      if (!testUserId) await supabase.rpc('release_function_lock', { p_name: 'send-onboarding-sequence' })
    }

    async function run(): Promise<Response> {
    // 800 (subido de 400 a 02/12): confirmado contra a BD que 400 estava a
    // ser esgotado TODOS os dias desde pelo menos 20/11, com ~376 pessoas
    // elegíveis a ficar de fora mesmo depois do limite, todos os dias,
    // sem recuperar. Causa provável: um lote grande de contas antigas
    // (step NULL, pré-feature) foi inscrito na sequência por volta de
    // 25/11 (pico de 691 envios nesse dia), subindo a procura real para
    // ~750-800/dia. 800 ainda fica com margem larga em relação ao crash de
    // 546 (WORKER_RESOURCE_LIMIT) de 12/11, que só aconteceu com 1538 de
    // uma vez.
    const MAX_SENT_PER_RUN = 800

    const emailById = new Map<string, string>()
    {
      let page = 1
      for (;;) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
        if (error) throw error
        for (const u of data.users) if (u.email) emailById.set(u.id, u.email)
        if (data.users.length < 200) break
        page++
      }
    }

    const PROFILE_COLS = 'id, full_name, role, organization_id, plan, created_at, onboarding_sequence_step, onboarding_opted_out, occupation, onboarding_sequence_sent_at'
    let profiles: Array<Record<string, any>>
    if (testUserId) {
      const { data, error } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', testUserId)
      if (error) throw error
      profiles = data ?? []
    } else {
      // Dois grupos, nunca um só order by. Quem já estava a receber
      // normalmente (step > 0) vem sempre primeiro, para nunca mais ficar
      // parado à espera do backlog, mesmo que o backlog seja mais antigo por
      // data de registo (bug descoberto 18/11, depois do Gustavo apontar que
      // 212 pessoas já em andamento ficaram sem o email do dia por o backlog
      // antigo (step=0) estar a ocupar o limite todo primeiro). Só depois de
      // servir toda a gente em andamento é que o resto da capacidade vai
      // para o backlog nunca tocado, mais antigos primeiro.
      // 19/11: o .gt('onboarding_sequence_step', 0) sozinho também apanhava
      // os 979 já graduados (step>=14), que não precisam de mais nenhum
      // email. O PostgREST tem um limite de 1000 linhas por select, e com
      // 1579 linhas a bater nesse filtro (979 graduados + 600 em
      // andamento), gente genuinamente ativa ficava de fora do resultado
      // sem erro nenhum, voltando a ficar presa, mesmo padrão do bug de
      // 18/11, desta vez introduzido por esta própria correção. O .lt
      // abaixo garante que só entram os 600 que precisam mesmo de email.
      // 27/11: .limit(3000) sozinho não chega. Além do corte de 1000
      // linhas por omissão do PostgREST, o projeto Supabase tem um
      // "Max Rows" nas API settings que ignora em silêncio qualquer
      // .limit() maior que esse teto, cortando sempre nas primeiras
      // linhas da ordenação. `continuity` já tinha 649 hoje (439 há 1
      // dia, a crescer rápido) e ia bater nisto em poucos dias, mesma
      // classe de bug que já rebentou na GTA VI e no continuous-cycle.
      // Paginação explícita com .range() em loop até uma página
      // incompleta é a única forma fiável.
      async function fetchAllPaged(builder: (q: ReturnType<typeof supabase.from>) => any) {
        const out: Array<Record<string, any>> = []
        for (let page = 0; ; page++) {
          const { data: chunk, error } = await builder(supabase.from('profiles')).range(page * 1000, page * 1000 + 999)
          if (error) throw error
          out.push(...(chunk ?? []))
          if (!chunk || chunk.length < 1000) break
        }
        return out
      }
      const continuity = await fetchAllPaged(q => q.select(PROFILE_COLS)
        .gt('onboarding_sequence_step', 0)
        .lt('onboarding_sequence_step', TOTAL_DAYS)
        .order('created_at', { ascending: true }))
      const backlog = await fetchAllPaged(q => q.select(PROFILE_COLS)
        .eq('onboarding_sequence_step', 0)
        .order('created_at', { ascending: true }))

      // 26/11: "continuity sempre primeiro" (comentário acima) resolveu o
      // bug de 18/11 mas criou o oposto: com 400+ pessoas em continuity
      // (hoje 439), o backlog do dia 1 nunca chega a ser tocado, 0 emails
      // de onboarding_day1 enviados desde 20/11, 228 perfis parados no
      // passo 0 há mais de 1 dia, alguns desde 17/11. Quota fixa reservada
      // para o backlog, sempre processada primeiro (mais antigos primeiro,
      // mesmo critério de sempre), garante que nenhum dos dois grupos
      // consegue esgotar o limite todo sozinho, independentemente de quão
      // grande qualquer um deles fique.
      const BACKLOG_QUOTA = 150
      const backlogArr = backlog ?? []
      profiles = [
        ...backlogArr.slice(0, BACKLOG_QUOTA),
        ...(continuity ?? []),
        ...backlogArr.slice(BACKLOG_QUOTA),
      ]
    }

    const now = new Date()
    let sent = 0
    let closed = 0
    const errors: string[] = []

    for (const p of (profiles ?? [])) {
      if (!testUserId && sent >= MAX_SENT_PER_RUN) break
      try {
        if (!testUserId && p.onboarding_opted_out) continue
        if (!testUserId && (p.onboarding_sequence_step == null || p.onboarding_sequence_step >= TOTAL_DAYS)) continue
        // 19/11: descoberto ao vivo que disparar a função mais do que uma
        // vez no mesmo dia (cron + corridas manuais de correção) avançava
        // a mesma pessoa vários passos seguidos nesse dia, porque nada
        // impedia isso além do dedup por email_type exato: alguém muito
        // atrasado é elegível para vários "dias" ao mesmo tempo. 293
        // pessoas chegaram a receber 3 emails de onboarding diferentes no
        // mesmo dia por causa disto (erro meu, ao corrigir o bug do .lt
        // acima com corridas manuais a mais, sem verificar este efeito).
        // Nunca mais processar quem já foi tocado hoje, seja qual for o
        // motivo da corrida.
        if (!testUserId && p.onboarding_sequence_sent_at && new Date(p.onboarding_sequence_sent_at).toISOString().slice(0, 10) === now.toISOString().slice(0, 10)) continue

        const step = forceStep ?? p.onboarding_sequence_step ?? 0
        if (step < 0 || step >= TOTAL_DAYS) { closed++; continue }

        const daysSinceSignup = p.created_at ? Math.floor((now.getTime() - new Date(p.created_at).getTime()) / 86400000) : 0
        const daysNeeded = step + 1 // step 0 → dia 1 (>=1 dia), step 13 → dia 14 (>=14 dias)
        if (!testUserId && daysSinceSignup < daysNeeded) continue

        const email = emailById.get(p.id)
        if (!email) continue
        const firstName = p.full_name?.split(' ')[0]
        const unsubSig = await signUserId(p.id, cronSecret)
        const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/onboarding-unsubscribe?u=${p.id}&sig=${unsubSig}`

        // hasProject/projectState são usados nos primeiros dias, para
        // escolher a variante de copy certa (já validado: falar como se
        // houvesse projeto para quem não tem nenhum matava o clique).
        // Ativação (CLAUDE.md) = 3+ secções em preview_blocks: quem criou o
        // projeto mas ficou por 1-2 secções é tratado como "incomplete",
        // não como "já tem projeto", porque receber copy de GitHub sync ou
        // testemunhos não ajuda quem nem chegou a publicar nada que valha
        // a pena mostrar.
        const { data: projectRows } = await supabase
          .from('projects')
          .select('preview_blocks, defense_date')
          .eq('user_id', p.id)
          .eq('entry_kind', 'full')
        const hasProject = (projectRows?.length ?? 0) > 0
        const hasCompleteProject = (projectRows ?? []).some(
          r => Array.isArray(r.preview_blocks) && r.preview_blocks.length >= 3
        )
        const projectState: ProjectState = !hasProject ? 'none' : hasCompleteProject ? 'complete' : 'incomplete'

        // Prazo real de defesa (ver urgencyBand): junta todas as
        // defense_date futuras dos projetos da pessoa e fica com a mais
        // próxima, é a que importa mais.
        const futureDefenses = (projectRows ?? [])
          .map(r => r.defense_date ? new Date(r.defense_date).getTime() : null)
          .filter((t): t is number => t !== null && t > Date.now())
        const daysToDefense = futureDefenses.length
          ? Math.max(0, Math.ceil((Math.min(...futureDefenses) - Date.now()) / 86400000))
          : null

        const builder = DAY_BUILDERS[step]
        const built = builder({ firstName, unsubscribeUrl, hasProject, projectState, code: discountCode, dia: step + 1, daysToDefense, isProfessional: isProfessionalOccupation(p.occupation) })
        const emailType = `onboarding_day${step + 1}`

        // Rede de segurança contra reenvio do mesmo dia: se o update de
        // onboarding_sequence_step abaixo falhar depois de um envio anterior
        // (timeout, queda de rede a meio do loop), o profile fica parado
        // nesse step e o cron do dia seguinte tentava mandar o MESMO dia
        // outra vez (aconteceu a um user real em produção, onboarding_day7
        // em 28/10 e 29/10). Confirmar aqui, mesmo que o step já devesse ter
        // avançado, é a única garantia real, já que envio e update do step
        // não são atómicos.
        if (!testUserId) {
          const { data: alreadySent } = await supabase
            .from('email_sends')
            .select('id')
            .eq('user_id', p.id)
            .eq('email_type', emailType)
            .limit(1)
          if (alreadySent?.length) {
            await supabase.from('profiles')
              .update({ onboarding_sequence_step: step + 1, onboarding_sequence_sent_at: now.toISOString() })
              .eq('id', p.id)
            continue
          }
        }

        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: FROM,
            to: email,
            subject: built.subject,
            html: built.html,
            headers: {
              'List-Unsubscribe': `<${unsubscribeUrl}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
          }),
        })
        if (!res.ok) { errors.push(await res.text()); continue }

        const { id: resendId } = await res.json()
        if (resendId) {
          await supabase.from('email_sends').insert({
            user_id: p.id,
            email_type: emailType,
            resend_id: resendId,
            to_email: email,
          })
        }
        sent++

        if (!testUserId) {
          await supabase.from('profiles')
            .update({ onboarding_sequence_step: step + 1, onboarding_sequence_sent_at: now.toISOString() })
            .eq('id', p.id)
          await supabase.rpc('touch_function_lock', { p_name: 'send-onboarding-sequence' })
        }
      } catch (e) {
        console.error('[send-onboarding-sequence] failed for', p.id, e)
        errors.push(String(e))
      }
    }

    return new Response(JSON.stringify({ ok: errors.length === 0, candidates: (profiles ?? []).length, sent, closed, errors }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
    } // fim de run()
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Erro interno.' }), { status: 500, headers: corsHeaders })
  }
})
