import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircleIcon as Check } from '@solar-icons/react/linear/check-circle'
import { CloseCircleIcon as CloseCircle } from '@solar-icons/react/linear/close-circle'
import { ArrowRightIcon as ArrowRight } from '@solar-icons/react/linear/arrow-right'
import { AltArrowDownIcon as ChevronDown } from '@solar-icons/react/linear/alt-arrow-down'
import { AltArrowDownIcon as ChevronDownBold } from '@solar-icons/react/bold/alt-arrow-down'
import { SquareAcademicCapIcon as GraduationCap } from '@solar-icons/react/linear/square-academic-cap'
import { InfoCircleIcon as InfoCircle } from '@solar-icons/react/linear/info-circle'
import { Navbar } from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { ONBOARDING_DISCOUNT_CODE_LABEL } from '../lib/plans'
import TestimonialsMarquee from '../components/TestimonialsMarquee'
import './Pricing.css'

/* ══════════════════════════════════════════════════════════════════════════
   PLANOS
   ──────────────────────────────────────────────────────────────────────────
   Fui ver como o HighLevel e o Linear fazem a deles antes de mexer outra
   vez. Os dois seguem a mesma disciplina, sem excepção: o card tem no
   máximo 4-5 linhas, cada uma um substantivo e um número ("250 issues",
   "Unlimited Sub-Accounts"), zero frases a vender o benefício por dentro
   do card — isso fica para o título da página. Tudo o resto (o inventário
   completo) vive numa tabela à parte, não no card.

   Esta versão seguiu essa disciplina a sério: cada card mostra só as 4
   linhas mais fortes desse plano, sem parágrafos de texto lá dentro. A
   tabela de comparação, mais abaixo, é que tem a lista toda.

   E continua a valer a regra anterior: o Showo não é só para a escola —
   "PAP"/"sair da escola" não aparece nas frases principais. As features
   de escola continuam na lista, só não são a promessa de nenhum plano.
   ══════════════════════════════════════════════════════════════════════════ */

const PLANS = [
  {
    id: 'free',
    name: 'Grátis',
    price: '€0',
    positioning: 'Começa a provar que sabes fazer.',
    cta: 'Começar grátis',
    ctaVariant: 'ghost',
    groups: [
      {
        label: 'Inclui',
        items: [
          { label: '2 projetos' },
          { label: 'Mesa de trabalho completa', tip: 'Editor completo e página pública, sem versão reduzida nem bloqueada.' },
          { label: 'Diário, agenda e lembretes' },
          { label: 'Certificado de projeto' },
        ],
      },
      {
        label: 'IA',
        ai: true,
        items: [
          { label: 'Coach IA', value: '10 msgs' },
          { label: 'Todas as outras ferramentas', value: 'para experimentar', subitems: ['Criar projeto', 'Entrevista guiada', 'Análise', 'Relatório', 'Narrativa IA', 'Exportar PowerPoint'] },
        ],
      },
    ],
  },
  {
    id: 'plus',
    name: 'Plus',
    priceMonthly: '€8,99',
    // Cupão SHOWO_ONBOARDING_2026, 50%/6 meses, aplica-se sozinho no
    // checkout desde que o create-checkout passou a aplicar o desconto
    // automaticamente. Sem isto aqui, quem vem direto à pricing (sem
    // passar pelo email) via o preço cheio e nunca sabe que o desconto
    // existe até já estar no Stripe.
    priceMonthlyDiscounted: '€4,49',
    priceAnnual: '€89,90',
    annualEquivalent: '€7,49/mês',
    // Mesmo cupão SHOWO_ONBOARDING_2026 (-50%), aplicado também ao anual.
    priceAnnualDiscounted: '€44,95',
    annualEquivalentDiscounted: '€3,75/mês',
    period: '/mês',
    positioning: 'Não pares a meio do caminho.',
    cta: 'Começar com o Plus',
    ctaVariant: 'primary',
    popular: true,
    inherits: 'Grátis',
    database: 'plus',
    groups: [
      {
        label: 'Mais',
        items: [
          { label: '15 projetos' },
          { label: 'Gerar imagens com IA', value: 'novo', tip: 'Descreve a capa ou ilustração que queres e a IA gera-a na hora, pronta a usar no projeto ou a descarregar. 5 imagens por mês.' },
          { label: 'Sincronização com o GitHub', icon: 'github', tip: 'O teu diário atualiza-se sozinho a cada push, sem teres de voltar cá para escrever nada.' },
          { label: 'Ficheiros de prova', value: '250MB', tip: 'Anexa PDFs, Word, PowerPoint ou imagens, qualquer ficheiro que prove o trabalho. Escolhes o que aparece na página pública.' },
          { label: 'Assistente semanal', tip: 'Todas as semanas recebes um email com o que avançaste, o que ficou parado e o que vem a seguir, sem teres de ir à procura.' },
          { label: 'Vagas de estágio', value: '3x mais hipóteses', tip: 'Vê e candidata-te a vagas publicadas por empresas parceiras, com o teu portfólio em vez de CV. Até 3 candidaturas por mês.' },
        ],
      },
      {
        label: 'IA',
        ai: true,
        items: [
          { label: 'Coach IA', value: '30 msgs' },
          { label: 'Toda a IA', value: '5x mais que o Grátis', subitems: ['Criar projeto', 'Entrevista guiada', 'Análise', 'Relatório', 'Narrativa IA'] },
          { label: 'Treino para entrevistas', value: 'novo', tip: 'A IA simula a banca ou o entrevistador, antecipa as perguntas difíceis e sugere respostas. Inclui também uma carta de apresentação gerada a partir do teu trabalho.' },
        ],
      },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceMonthly: '€17,99',
    priceMonthlyDiscounted: '€8,99',
    priceAnnual: '€179,90',
    annualEquivalent: '€14,99/mês',
    priceAnnualDiscounted: '€89,95',
    annualEquivalentDiscounted: '€7,50/mês',
    period: '/mês',
    positioning: 'Chega à conversa com prova, não com promessas.',
    cta: 'Ir para Pro',
    ctaVariant: 'primary',
    inherits: 'Plus',
    career: true,
    groups: [
      {
        label: 'Mais',
        items: [
          { label: 'Projetos ilimitados' },
          { label: 'Gerar imagens com IA', value: '15/mês', tip: 'Descreve a capa ou ilustração que queres e a IA gera-a na hora, pronta a usar no projeto ou a descarregar.' },
          { label: 'Exportar PowerPoint', value: 'sem limite' },
          { label: 'Ficheiros de prova', value: '1GB', tip: 'Anexa PDFs, Word, PowerPoint ou imagens, qualquer ficheiro que prove o trabalho. Escolhes o que aparece na página pública.' },
          { label: 'Link à tua medida', tip: 'Tira o código aleatório do link do teu projeto e escolhe o teu próprio texto.' },
          { label: 'Vagas de estágio', value: 'candidaturas ilimitadas', tip: 'Vê e candidata-te a vagas publicadas por empresas parceiras, com o teu portfólio em vez de CV. Sem limite de candidaturas por mês.' },
        ],
      },
      {
        label: 'IA',
        ai: true,
        items: [
          { label: 'Coach IA', value: '50 msgs' },
          { label: 'Toda a IA', value: 'dobro do Plus', subitems: ['Criar projeto', 'Entrevista guiada', 'Análise', 'Relatório', 'Narrativa IA', 'Treino para entrevistas', 'Carta de apresentação'] },
        ],
      },
    ],
  },
]

/* Tabela comparativa — três cards lado a lado obrigam a decorar o que muda
   de um para o outro. Uma tabela deixa comparar linha a linha de relance.
   A conta escola fica fora: não é self-serve, é vendida à instituição. */
/* Os números de utilizações de IA (msgs, x vezes) saíram daqui. Viviam
   também em cada cartão, repetidos, e só confundiam numa página de vendas.
   Ficam só o que é capacidade real (armazenamento, projetos) e o que é
   uma funcionalidade a mais, não uma quantidade. */
const COMPARE_ROWS = [
  { label: 'Ficheiros de prova', free: false, plus: '250MB', pro: '1GB' },
  { label: 'Projetos', free: '2', plus: '15', pro: 'Ilimitados' },
  { label: 'Gerar imagens com IA', free: false, plus: '5x/mês', pro: '15x/mês' },
  { label: 'Coach IA', free: '10 msgs', plus: '30 msgs', pro: '50 msgs' },
  { label: 'Criar projeto com IA', free: '3x', plus: '15x', pro: '30x' },
  { label: 'Entrevista guiada', free: '3x', plus: '15x', pro: '30x' },
  { label: 'Análise de projeto', free: '1x', plus: '10x', pro: '25x' },
  { label: 'Relatório do projeto', free: '1x', plus: '5x', pro: '10x' },
  { label: 'Narrativa IA', free: '1x', plus: '10x', pro: '25x' },
  { label: 'Treino para entrevistas', free: false, plus: '5x', pro: '25x' },
  { label: 'Carta de apresentação IA', free: false, plus: '5x', pro: '25x' },
  { label: 'Exportar PowerPoint', free: '3x', plus: '15x', pro: 'Ilimitado' },
  { label: 'Assistente semanal por email', free: false, plus: true, pro: true },
  { label: 'Sincronização com o GitHub', free: false, plus: true, pro: true },
  { label: 'Vagas de estágio', free: false, plus: '3x/mês', pro: 'Ilimitadas' },
]

const FAQ = [
  {
    q: 'O que acontece quando esgoto os limites de um mês?',
    a: 'As gerações com IA dessa funcionalidade ficam bloqueadas até ao início do mês seguinte, quando renovam sozinhas. O resto da plataforma continua disponível sem limite: editor, portfólio, diário e agenda.',
  },
  {
    q: 'Posso cancelar quando quiser?',
    a: 'Sim, nas definições da conta, a qualquer momento. Continuas com acesso ao plano até ao fim do período já pago, sem penalização nenhuma.',
  },
  {
    q: 'A minha escola paga por mim?',
    a: 'Se a tua escola tiver conta institucional no Showo, és promovido automaticamente assim que entras na turma com o código dela. Não pagas nada.',
  },
  {
    q: 'Podem pagar por mim?',
    a: 'Sim. O checkout aceita qualquer cartão, não precisa de estar em teu nome.',
  },
  {
    q: 'Os meus projetos ficam visíveis publicamente?',
    a: 'Um projeto novo começa sempre privado. Só fica visível a quem tem o link, e só entra em motores de busca como o Google, depois de tu próprio o marcares como público nas definições do projeto.',
  },
]

// Marca oficial do GitHub (Octicon mark-github) — usada em vez do check
// genérico só neste item, porque a marca reconhecível vende mais confiança
// do que um ✓ qualquer ("integra mesmo com o GitHub a sério").
function GithubMark({ size = 14, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

function ComparisonCell({ value }) {
  if (value === false) return <CloseCircle size={16} className="pricing-cmp-no" />
  if (value === true) return <Check size={14} className="pricing-cmp-yes" />
  return <span>{value}</span>
}

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`pricing-faq-item${open ? ' is-open' : ''}`}>
      <button className="pricing-faq-q" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span>{q}</span>
        <ChevronDown size={16} className="pricing-faq-chevron" />
      </button>
      <div className="pricing-faq-a-wrap">
        <div className="pricing-faq-a-clip">
          <p className="pricing-faq-a">{a}</p>
        </div>
      </div>
    </div>
  )
}

const PLAN_ORDER = { free: 0, plus: 1, pro: 2 }

export default function Pricing() {
  const navigate = useNavigate()
  const { user, planId, profile, isSchoolAccount, logFunnelEvent } = useAuth()
  const [loading, setLoading] = useState(null)
  const [annual, setAnnual] = useState(false)
  const [openTip, setOpenTip] = useState(null) // "<planId>:<label>" do tooltip aberto, ou null

  // Fecha o tooltip ao clicar fora dele (em qualquer sítio da página).
  useEffect(() => {
    if (!openTip) return
    function onPointerDown(e) {
      if (!e.target.closest('.pricing-tip-wrap')) setOpenTip(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [openTip])

  const isTeacher = profile?.role === 'professor'
  if (user && (isTeacher || isSchoolAccount)) {
    navigate('/dashboard', { replace: true })
    return null
  }
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  if (user && profile?.role === 'professor') {
    navigate('/dashboard', { replace: true })
    return null
  }

  async function handleCta(plan) {
    if (!user) { navigate('/register'); return }
    if (plan.id === 'free') { navigate('/dashboard'); return }
    if (plan.id === planId) return
    logFunnelEvent('checkout_started', plan.id)
    setLoading(plan.id)
    setError('')
    setNotice('')
    try {
      const { data, error: fnErr } = await supabase.functions.invoke(
        'whop-create-checkout-session',
        { body: { plan: plan.id, period: annual ? 'annual' : 'monthly' } },
      )
      if (fnErr || !data?.url) { setError('Erro ao iniciar pagamento. Tenta novamente.'); return }
      // Só agora é que se confirma que o Whop respondeu com uma sessão
      // válida, por isso só agora se regista quem chegou mesmo ao checkout
      // (checkout_started, acima, só sabe que a pessoa clicou, não que o
      // pedido teve sucesso).
      logFunnelEvent('checkout_redirected', plan.id)
      // O preço com desconto que esta página mostra (confirmado na Whop,
      // 16/11: o plano está configurado com o preço cheio, €8,99, não os
      // €4,49) só sai se a pessoa escrever o código no checkout da Whop.
      // Não há forma de o aplicar sozinho a partir daqui, por isso copia-se
      // o código antes de redirecionar, para ela só ter de colar.
      const discounted = annual ? plan.priceAnnualDiscounted : plan.priceMonthlyDiscounted
      if (discounted) {
        try {
          await navigator.clipboard.writeText(ONBOARDING_DISCOUNT_CODE_LABEL)
          setNotice(`Código ${ONBOARDING_DISCOUNT_CODE_LABEL} copiado. Cola-o no checkout para pagares ${discounted}.`)
          await new Promise(resolve => setTimeout(resolve, 1200))
        } catch { /* clipboard pode falhar (sem permissão/http). Segue sem bloquear o pagamento */ }
      }
      window.location.href = data.url
    } catch {
      setError('Erro ao iniciar pagamento. Tenta novamente.')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="pricing-page">
      <Navbar />
      <div className="pricing-container">
        {error && <div className="pricing-toast">{error}</div>}
        {notice && <div className="pricing-toast pricing-toast--info">{notice}</div>}

        <header className="pricing-header">
          <h1>Mostra o trabalho. Não contes sobre ele.</h1>
        </header>

        <div className="pricing-proof">
          <GraduationCap size={15} />
          {/* "Escolas profissionais" sozinho dizia a quem não anda na escola
              que isto não é para ele. Universidades entram porque há
              testemunhos reais de lá (Coimbra, Aveiro) — não se alarga mais
              do que isso sem haver quem o diga. */}
          <span>Já usado por alunos e professores em escolas e universidades portuguesas.</span>
        </div>

        <div className="pricing-period-toggle" role="group" aria-label="Periodicidade do pagamento">
          <button
            type="button"
            className={`pricing-period-btn${!annual ? ' is-active' : ''}`}
            onClick={() => setAnnual(false)}
          >
            Mensal
          </button>
          <button
            type="button"
            className={`pricing-period-btn${annual ? ' is-active' : ''}`}
            onClick={() => setAnnual(true)}
          >
            Anual
          </button>
        </div>

        <div className="pricing-grid">
          {PLANS.map(plan => {
            const isCurrent = user && plan.id === planId
            const isDowngrade = user && !isCurrent && PLAN_ORDER[plan.id] < PLAN_ORDER[planId || 'free']
            return (
              <div key={plan.id} className={`pricing-card${plan.popular ? ' is-popular' : ''}${plan.career ? ' is-career' : ''}`}>
                {plan.popular && <span className="pricing-flag"><span className="pricing-flag-text">Mais escolhido</span></span>}
                {plan.career && <span className="pricing-flag pricing-flag--career">Mais valor</span>}

                <div className="pricing-card-head">
                  <h2 className="pricing-name">{plan.name}</h2>
                  <p className="pricing-tagline">{plan.positioning}</p>
                </div>

                {/* Badge do código, acima do preço e bem visível (pedido do
                    Gustavo, 23/11): sem isto, quem vê o preço riscado sem
                    perceber que o desconto exige colar um código no
                    checkout (ver handleCta acima, não é automático) acha
                    que o preço "normal" subiu, não que há uma promoção. */}
                {((annual && plan.priceAnnualDiscounted) || (!annual && plan.priceMonthlyDiscounted)) && (
                  <div className="pricing-discount-badge-wrap">
                    <span className="pricing-discount-badge">Código {ONBOARDING_DISCOUNT_CODE_LABEL} · -50%</span>
                    <ChevronDownBold size={22} className="pricing-discount-arrow" />
                  </div>
                )}

                <div className="pricing-price">
                  {/* Preço riscado: SHOWO50 (-50%, colado manualmente no
                      checkout, ver handleCta), tanto no mensal como no
                      anual. Antes disto, o riscado do anual era mensal × 12
                      (poupança de pagar anual, sem ligação ao cupão) e o
                      preço cheio aparecia como se já tivesse desconto, o
                      cupão nunca se aplicava no anual, nem aqui nem no
                      checkout real (create-annual-checkout). */}
                  {annual && plan.priceAnnualDiscounted && (
                    <span className="pricing-amount-old">{plan.priceAnnual}</span>
                  )}
                  {!annual && plan.priceMonthlyDiscounted && plan.priceMonthly && (
                    <span className="pricing-amount-old">{plan.priceMonthly}</span>
                  )}
                  <span className="pricing-amount">
                    {annual && plan.priceAnnual
                      ? (plan.priceAnnualDiscounted ?? plan.priceAnnual)
                      : !annual && plan.priceMonthlyDiscounted
                        ? plan.priceMonthlyDiscounted
                        : plan.priceMonthly ?? plan.price}
                  </span>
                  {plan.period && <span className="pricing-period">{annual && plan.priceAnnual ? '/ano' : plan.period}</span>}
                </div>
                {annual && plan.priceAnnualDiscounted ? (
                  <p className="pricing-annual-note">equivale a {plan.annualEquivalentDiscounted ?? plan.annualEquivalent}</p>
                ) : annual && plan.annualEquivalent ? (
                  <p className="pricing-annual-note">equivale a {plan.annualEquivalent}</p>
                ) : plan.weeklyNote ? (
                  /* Ao dia os cêntimos não dizem nada a ninguém; à semana
                     já se compara com alguma coisa real. É a mesma conta,
                     não uma promessa nova. */
                  <p className="pricing-annual-note">{plan.weeklyNote}</p>
                ) : null}
                {isCurrent ? (
                  <div className="pricing-current"><Check size={14} /> Plano atual</div>
                ) : isDowngrade ? (
                  <button className="pricing-cta pricing-cta--ghost" onClick={() => navigate('/settings')}>
                    Gerir subscrição
                  </button>
                ) : (
                  <button
                    className={`pricing-cta pricing-cta--${plan.ctaVariant}`}
                    onClick={() => handleCta(plan)}
                    disabled={loading === plan.id}
                  >
                    {loading === plan.id ? 'A redirecionar…' : <>{plan.cta} <ArrowRight size={14} /></>}
                  </button>
                )}
                {/* Reduz o atrito de decidir pagar — facto real (já está na
                    FAQ), só posto onde é mais preciso: mesmo ao lado do
                    botão. Grátis não precisa, não há nada para cancelar. */}
                {plan.id !== 'free' && !isCurrent && !isDowngrade && (
                  <p className="pricing-cta-note">Cancela quando quiseres, sem letras miúdas.</p>
                )}
                {/* O badge do código acima, junto ao preço, já diz
                    "código SHOWO50" à vista de toda a gente. É o que
                    o Gustavo quis (16/11): o código não é segredo, é a
                    chamada em si que é exclusiva ("liguei só a um grupo
                    pequeno"), não o código. Nada a acrescentar aqui. */}

                {/* "Tudo do X, mais…" em vez de repetir a mesma lista três
                    vezes: o que interessa é a diferença, não o inventário. */}
                {plan.inherits && (
                  <p className="pricing-inherits">Tudo do <strong>{plan.inherits}</strong>, mais:</p>
                )}

                {plan.groups.map(group => (
                  <div key={group.label} className="pricing-group">
                    {group.ai ? (
                      <span className="pricing-group-label">
                        <span className="pricing-ai-badge">IA</span> limitada por mês
                      </span>
                    ) : !plan.inherits && (
                      <span className="pricing-group-label">{group.label}</span>
                    )}
                    <ul className="pricing-list">
                      {group.items.map(item => {
                        const tipKey = `${plan.id}:${item.label}`
                        const tipOpen = openTip === tipKey
                        return (
                          <li key={item.label} className="pricing-item">
                            {item.icon === 'github'
                              ? <GithubMark size={17} className="pricing-check pricing-check-github" />
                              : <Check size={14} className="pricing-check" />}
                            <span className="pricing-item-body">
                              <span className="pricing-item-main">
                                <span className="pricing-item-label-wrap">
                                  <span className="pricing-item-label">{item.label}</span>
                                  {item.tip && !item.subitems && (
                                    <span className="pricing-tip-wrap">
                                      <button
                                        type="button"
                                        className="pricing-tip-btn"
                                        aria-label={`O que é: ${item.label}`}
                                        onClick={() => setOpenTip(tipOpen ? null : tipKey)}
                                      >
                                        <InfoCircle size={13} />
                                      </button>
                                      {tipOpen && (
                                        <span className="pricing-tip-pop" role="tooltip">
                                          {item.tip}
                                        </span>
                                      )}
                                    </span>
                                  )}
                                </span>
                                {item.value && <span className="pricing-item-value">{item.value}</span>}
                              </span>
                              {/* Em vez de esconder a lista de ferramentas atrás de um
                                  tooltip, mostra-a logo — uma marca que ninguém conhece
                                  ainda ganha mais em mostrar do que em resumir. */}
                              {item.subitems && (
                                <span className="pricing-subitems">
                                  {item.subitems.join(' · ')}
                                </span>
                              )}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )
          })}
        </div>

        <p className="pricing-foot">
          Os números exatos de cada ferramenta estão na tabela mais abaixo.
          Muda ou cancela quando quiseres. Contas de escola têm acesso incluído para todos os alunos.
        </p>

        {/* ══════════════ A OBJEÇÃO QUE NINGUÉM ESCREVIA ══════════════
            "Porquê pagar se tenho IA grátis noutro lado?" é o primeiro
            pensamento de quem chega aqui. Dois parágrafos curtos, frases
            normais, sem travessão nenhum — nem para separar ideias a meio
            da frase, nem para ligar duas frases com o mesmo peso. Isso lê-se
            a léguas a texto de IA, tal como três frases em espelho a dizer
            a mesma coisa de três maneiras diferentes. */}
        <section className="pricing-section pricing-section--narrow">
          <h2 className="pricing-section-title">E porquê isto, se há IA grátis em todo o lado?</h2>
          <p className="pricing-why-text">
            Um chat esquece tudo assim que fechas a aba. Aqui não: o que escreveste sobre o
            projeto há três semanas continua lá, e a IA usa isso para te ajudar hoje. Não
            precisas de explicar tudo outra vez.
          </p>
          <p className="pricing-why-text">
            No fim também não ficas só com uma conversa. Ficas com uma página publicada: o
            trabalho, as provas e a evolução ao longo do tempo, tudo num link que podes
            mandar a um cliente, a um professor ou a um recrutador.
          </p>
        </section>

        {/* ══════════════ TESTEMUNHOS ══════════════ */}
        <section className="pricing-section">
          <h2 className="pricing-section-title">Quem já usa</h2>
          <TestimonialsMarquee />
        </section>

        {/* ══════════════ TABELA COMPARATIVA ══════════════ */}
        <section className="pricing-section">
          <h2 className="pricing-section-title">Compara linha a linha</h2>
          <div className="pricing-cmp-wrap">
            <table className="pricing-cmp">
              <thead>
                <tr>
                  <th></th>
                  <th>Grátis</th>
                  <th className="pricing-cmp-highlight">Plus</th>
                  <th>Pro</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map(row => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td><ComparisonCell value={row.free} /></td>
                    <td className="pricing-cmp-highlight"><ComparisonCell value={row.plus} /></td>
                    <td><ComparisonCell value={row.pro} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ══════════════ FAQ ══════════════ */}
        <section className="pricing-section pricing-section--narrow">
          <h2 className="pricing-section-title">Perguntas frequentes</h2>
          <div className="pricing-faq">
            {FAQ.map(item => <FaqItem key={item.q} {...item} />)}
          </div>
        </section>
      </div>
    </div>
  )
}
