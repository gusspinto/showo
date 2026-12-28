import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { claimAnonymousProjects } from '../lib/claimAnonymousProjects'
import { ArrowLeftIcon as ArrowLeft } from '@solar-icons/react/bold/arrow-left'
import { LetterIcon as Mail } from '@solar-icons/react/bold/letter'
import { CheckCircleIcon as Check } from '@solar-icons/react/bold/check-circle'
import { EyeIcon as EyeOpen } from '@solar-icons/react/bold/eye'
import { EyeClosedIcon as EyeClosed } from '@solar-icons/react/bold/eye-closed'
// Ícones dos cartões de papel do registo — escolhidos um a um, ao contrário
// do mapeamento automático aplicado ao resto da app.
import { DiplomaIcon } from '@solar-icons/react/bold/diploma'
import { UsersGroupRoundedIcon } from '@solar-icons/react/bold/users-group-rounded'
import { Book2Icon } from '@solar-icons/react/bold/book-2'
import { MagnifierIcon } from '../components/icons/MagnifierIcon'
import { Buildings2Icon } from '@solar-icons/react/bold/buildings-2'
import AuthSidePanel from '../components/AuthSidePanel'
import GoogleButton from '../components/GoogleButton'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { OCCUPATIONS } from '../lib/occupations'
import { Select } from '../components/ui'
import PhoneInput from '../components/PhoneInput'
import { isValidPhoneNumber } from 'libphonenumber-js'

const C = {
  bg:          'var(--color-bg)',
  border:      'var(--color-border)',
  blue:        'var(--color-primary)',
  muted:       'var(--color-text-secondary)',
  text:        'var(--color-text)',
  error:       'var(--color-error)',
}

const REGISTER_PHRASES = [
  { lead: 'Cria o teu', highlight: 'portfólio.' },
  { lead: 'Começa a', highlight: 'mostrar-te.' },
  { lead: 'Junta-te a quem', highlight: 'já mostra.' },
]

const ROLES = [
  // Rótulo "Individual" e não "Aluno" — o valor interno do role continua
  // 'aluno' (sem role novo na base de dados), mas quem já saiu da escola e
  // usa o Showo como portefólio/procura de emprego não devia ver-se
  // chamado de "Aluno" no ecrã.
  { id: 'aluno',               icon: <DiplomaIcon size={23} />,           label: 'Individual',          sub: 'Conta pessoal',             color: 'var(--color-primary)' },
  { id: 'aluno_institucional', icon: <UsersGroupRoundedIcon size={23} />, label: 'Aluno Institucional',  sub: 'Tenho código de turma',     color: 'var(--color-primary)' },
  { id: 'professor',           icon: <Book2Icon size={23} />,             label: 'Professor',            sub: 'Gerir turmas e alunos',     color: 'var(--color-success)' },
  { id: 'recrutador',          icon: <MagnifierIcon size={21} />,         label: 'Recrutador',           color: 'var(--color-accent)', disabled: true },
  { id: 'empresa',             icon: <Buildings2Icon size={23} />,        label: 'Empresa',              color: 'var(--color-warning)', disabled: true },
]

// Nível 1 do registo: primeiro escolhe-se a categoria, só depois (quando há
// mais que um papel dentro dela) o papel específico. "Individual" fica só
// com Aluno — serve tanto quem ainda estuda como quem já saiu da escola e
// usa o Showo como portfólio/procura de emprego; não há um papel
// "freelancer" à parte, seria distinção sem diferença nas funcionalidades.
const CATEGORIES = [
  {
    id: 'individual', label: 'Conta Individual',
    icon: <DiplomaIcon size={23} />, roleIds: ['aluno'],
  },
  {
    id: 'escola', label: 'Versão Escola', sub: 'Aluno institucional ou Professor',
    icon: <UsersGroupRoundedIcon size={23} />, roleIds: ['aluno_institucional', 'professor'],
  },
  {
    id: 'empresa', label: 'Empresa', sub: 'Recrutadores', disabled: true,
    icon: <Buildings2Icon size={23} />, roleIds: ['recrutador'],
  },
]

function EyeIcon({ visible }) {
  return (
    <span className="auth-eye-stack">
      <EyeOpen size={18} className={`auth-eye-icon${visible ? "" : " is-visible"}`} />
      <EyeClosed size={18} className={`auth-eye-icon${visible ? " is-visible" : ""}`} />
    </span>
  )
}

function Field({ label, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label style={{ color: C.muted, fontSize: 13, fontWeight: 500 }}>{label}</label>
      {children}
    </div>
  )
}

function Input({ type = 'text', value, onChange, placeholder, required }) {
  const [focused, setFocused] = useState(false)
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className="auth-field-wrap" style={{ borderColor: focused ? C.blue : C.border, boxShadow: focused ? '0 0 0 3px var(--color-primary-subtle)' : 'none' }}>
      <input
        type={isPassword ? (show ? 'text' : 'password') : type}
        value={value} onChange={onChange} placeholder={placeholder} required={required}
        className="auth-input"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {isPassword && (
        <button
          type="button" onClick={() => setShow(s => !s)} tabIndex={-1}
          className="auth-icon-btn"
          style={{ color: show ? C.blue : C.muted }}
        >
          <EyeIcon visible={show} />
        </button>
      )}
    </div>
  )
}

export default function Register() {
  const navigate = useNavigate()
  const location = useLocation()
  /* Depois de criar conta, voltar ao sítio de onde vieram. Sem isto, quem
     começava a criar um projeto e era mandado registar-se acabava na
     dashboard, sem nada que ligasse ao que estava a fazer — e a intenção
     perdia-se ali. Só aceitamos caminhos internos, para o ?next não poder
     ser usado como redirect aberto. */
  const rawNext = new URLSearchParams(location.search).get('next')
  const nextPath = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null
  const claimSlug = location.state?.claimSlug ?? null
  const { theme } = useTheme()
  const { user, refreshProfile } = useAuth()

  // Uma sessão já existente ao ENTRAR nesta página (ex: mudar o URL para
  // /register à mão enquanto autenticado) redireciona logo para a
  // dashboard — não faz sentido dar acesso ao ecrã de criar conta a quem
  // já tem uma. Mas a sessão criada PELO PRÓPRIO fluxo de registo (signUp
  // com autoconfirm, ou o auto-login depois de confirmar por outro
  // dispositivo) não deve disparar isto — por isso o `hasStartedSignup` fica
  // true assim que o registo começa, e o guard ignora o user a partir daí.
  const hasStartedSignup = useRef(false)
  useEffect(() => {
    if (user && !hasStartedSignup.current) {
      // Este caminho não passa por /welcome, por isso ninguém mais limpa
      // a chave guardada abaixo — se não limparmos aqui, fica a apontar
      // para um destino já sem relação numa próxima visita sem next.
      try { localStorage.removeItem('showo_post_auth_next') } catch { /* ignore */ }
      navigate(nextPath ?? '/dashboard', { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  // Guardado em localStorage (não só na URL) para sobreviver à confirmação
  // de email por outro separador do MESMO browser e ao vaivém do OAuth do
  // Google — /welcome lê e limpa esta chave assim que o fluxo normal dela
  // termina. Não sobrevive a um separador/dispositivo diferente, só não
  // precisa de URL para o fazer no mesmo.
  useEffect(() => {
    if (nextPath) localStorage.setItem('showo_post_auth_next', nextPath)
    else localStorage.removeItem('showo_post_auth_next')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextPath])

  // Detect context to skip role selection
  const params = new URLSearchParams(location.search)
  const professorCodeParam = params.get('professor_code') ?? ''
  const autoRole = claimSlug ? 'aluno' : professorCodeParam ? 'professor' : ''
  const autoCategory = autoRole === 'aluno' ? 'individual' : autoRole === 'professor' ? 'escola' : ''

  // Passos: 'category' → 'role' (só quando a categoria tem mais que um
  // papel) → 'identity' (nome, email, campos específicos do papel) →
  // 'security' (password + telemóvel — só aqui, no fluxo por email; quem
  // usa Google nunca passa por este passo).
  const [step, setStep] = useState(autoRole ? 'identity' : 'category')
  const [category, setCategory] = useState(autoCategory)
  const [role, setRole] = useState(autoRole)
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [school, setSchool] = useState('')
  const [occupation, setOccupation] = useState('')
  // Pré-preenchido quando se vem do passo "Continuar com email" da home
  // mobile — a pessoa já escreveu o email lá, não devia ter de o repetir.
  const [email, setEmail] = useState(() => params.get('email') || '')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')

  const selectedCategory = CATEGORIES.find(c => c.id === category)

  function selectCategory(catId) {
    const cat = CATEGORIES.find(c => c.id === catId)
    if (!cat || cat.disabled) return
    setCategory(catId)
    if (cat.roleIds.length === 1) {
      setRole(cat.roleIds[0])
      setStep('identity')
    } else {
      setRole('')
      setStep('role')
    }
  }

  const [inviteCode, setInviteCode] = useState(professorCodeParam)
  const [accountCreated, setAccountCreated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [confirmationPending, setConfirmationPending] = useState(false)
  const [resendState, setResendState] = useState('idle')
  const [detectedOrg, setDetectedOrg] = useState(null) // { id, name, plan } | null
  const [emailTypoSuggestion, setEmailTypoSuggestion] = useState(null) // domínio correto sugerido, ou null

  // ── Partner-company invite (?empresa_convite=<token>) — a professor added
  // this company in Parceiros.jsx and emailed this link. It unlocks the
  // otherwise-disabled 'empresa' role for this one signup and, once claimed,
  // links the new account to the leads the professor already tracked. ──
  const refCode = params.get('ref') || ''
  useEffect(() => {
    if (refCode) localStorage.setItem('showo_ref', refCode)
  }, [refCode])

  const partnerToken = new URLSearchParams(location.search).get('empresa_convite')
  const [partnerInvite, setPartnerInvite] = useState(null) // { name, sector, already_claimed } | 'invalid' | null (loading)
  const isPartnerFlow = partnerInvite && partnerInvite !== 'invalid' && !partnerInvite.already_claimed

  useEffect(() => {
    if (!partnerToken) return
    supabase.rpc('get_partner_company_invite_info', { p_token: partnerToken }).then(({ data, error: err }) => {
      const row = Array.isArray(data) ? data[0] : data
      if (err || !row) { setPartnerInvite('invalid'); return }
      setPartnerInvite(row)
      if (!row.already_claimed) {
        setCategory('empresa')
        setRole('empresa')
        setCompany(row.name || '')
        setStep('identity')
      }
    })
  }, [partnerToken])

  const [classCode, setClassCode] = useState('')

  // Typos comuns de domínio, apanhados antes do envio, não depois do bounce.
  // Caso real: "victorhsilva2104@gmail.ocm" nunca chegou a confirmar a conta,
  // o email ficou para sempre em bounce silencioso sem o utilizador perceber
  // porquê.
  const COMMON_EMAIL_TYPOS = {
    'gmail.ocm': 'gmail.com', 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.con': 'gmail.com',
    'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
    'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.con': 'outlook.com',
    'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  }

  async function checkEmailDomain(emailValue) {
    const domain = emailValue.split('@')[1]?.trim().toLowerCase()
    if (!domain || !domain.includes('.')) { setDetectedOrg(null); setEmailTypoSuggestion(null); return }
    setEmailTypoSuggestion(COMMON_EMAIL_TYPOS[domain] ?? null)
    const { data } = await supabase.rpc('get_organization_by_domain', { p_domain: domain })
    const row = Array.isArray(data) ? data[0] : data
    setDetectedOrg(row ?? null)
  }

  const needsCompany = role === 'recrutador' || role === 'empresa'
  const needsSchool = role === 'professor'
  const needsInviteCode = role === 'professor'
  const needsClassCode = role === 'aluno_institucional'
  const needsPhone = role !== 'professor'
  // Só a conta Individual pergunta "o que fazes" — institucional/professor/
  // empresa já dizem isso pelo próprio papel escolhido.
  const needsOccupation = role === 'aluno' && category === 'individual'
  const effectiveRole = role === 'aluno_institucional' ? 'aluno' : role

  async function redeemInviteCode() {
    const { error: codeErr } = await supabase.rpc('redeem_professor_invite_code', {
      p_code: inviteCode.trim(),
      p_full_name: name.trim(),
      p_school: school.trim(),
    })
    return !codeErr
  }

  async function claimPartnerInvite() {
    const { error: claimErr } = await supabase.rpc('claim_partner_company_invite', { p_token: partnerToken })
    return !claimErr
  }

  // Tudo o que falta depois de existir uma sessão válida — resgatar convite/
  // turma/parceiro, guardar geo/telefone, referral, welcome email, reclamar
  // projetos anónimos, e ir para a dashboard. Corre tanto logo a seguir ao
  // signUp (quando não precisa de confirmação de email) como mais tarde,
  // quando a confirmação chega por outro dispositivo (ver autoLoginAfterConfirm).
  async function finishAccountSetup() {
    if (needsInviteCode) {
      const ok = await redeemInviteCode()
      if (!ok) {
        setLoading(false)
        setAccountCreated(true)
        setError('A tua conta foi criada, mas o código de acesso é inválido ou já foi utilizado. Verifica o código e tenta novamente.')
        return
      }
      await refreshProfile()
    }

    if (isPartnerFlow) {
      const ok = await claimPartnerInvite()
      if (!ok) {
        setLoading(false)
        setAccountCreated(true)
        setError('A tua conta foi criada, mas não foi possível ligá-la a esta empresa. O convite pode já ter sido usado.')
        return
      }
      await refreshProfile()
    }

    if (needsClassCode) {
      const { data: regResult } = await supabase.rpc('register_institutional_student', { p_class_code: classCode.trim(), p_email: email.trim() })
      if (!regResult?.ok) {
        setLoading(false)
        setAccountCreated(true)
        if (regResult?.reason === 'class_not_found') {
          setError('A tua conta foi criada, mas o código de turma é inválido. Verifica com o teu professor.')
        } else if (regResult?.reason === 'domain_mismatch') {
          setError(`A tua conta foi criada, mas o teu email tem de ser @${regResult.expected_domain} para entrar na turma de ${regResult.school_name}.`)
        } else {
          setError('A tua conta foi criada, mas houve um erro ao entrar na turma. Tenta novamente.')
        }
        return
      }
      await refreshProfile()
    }

    // Associate school organization if the email domain matches
    if (detectedOrg) {
      await supabase.rpc('associate_organization_by_email').catch(() => {})
    }

    // Referrer/UTM já foram gravados via pending_signup_* no signUp() (sobrevivem
    // à espera de confirmação de email, ao contrário de um update aqui, que só
    // corria quando esta função era mesmo chamada — o que falhava sempre que a
    // pessoa confirmava por outro caminho). A geolocalização é preenchida mais
    // tarde, no primeiro login real, em AuthContext — não vale a pena bloquear
    // aqui por um lookup de IP.
    const { data: { user: newUser } } = await supabase.auth.getUser()

    // Claim referral code (ambassador system)
    if (newUser) {
      const storedRef = localStorage.getItem('showo_ref')
      if (storedRef) {
        await supabase.rpc('claim_referral', { code: storedRef }).catch(() => {})
        localStorage.removeItem('showo_ref')
      }
    }

    // Send welcome email (fire-and-forget) — só para quem cria projeto,
    // o texto ("organiza o teu projeto") não faz sentido para professores
    if (newUser && effectiveRole !== 'professor') {
      supabase.functions.invoke('send-welcome-email').catch(() => {})
    }

    // Claim all anonymously-created projects from this browser (edit_token_* in localStorage)
    let claimedSlugs = []
    if (newUser) {
      claimedSlugs = await claimAnonymousProjects(newUser.id)
    }

    setLoading(false)
    const primaryClaimed = claimSlug || claimedSlugs[0]
    // Quem não é professor e ainda não tem projeto nenhum vai direto para
    // /novo em vez da dashboard vazia — é o mesmo problema de ativação que
    // levava a muitas contas nunca criarem um projeto, e que continuava a
    // acontecer aos novos públicos (freelancers, profissionais) depois da
    // expansão para lá de estudantes. Professor fica de fora: gere turmas,
    // não cria projeto próprio. Quem já reclamou um projeto anónimo, ou veio
    // de um ?next explícito, segue esse caminho.
    const createsOwnProject = effectiveRole !== 'professor'
    const destination = nextPath ?? (createsOwnProject && !primaryClaimed ? '/novo' : '/dashboard')
    navigate(destination, primaryClaimed ? { state: { claimedSlug: primaryClaimed } } : undefined)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    hasStartedSignup.current = true

    // Account already exists (signUp succeeded on a previous attempt) — this
    // submit is just retrying the invite code / partner claim / class join.
    if (accountCreated) {
      if (isPartnerFlow) {
        setLoading(true)
        const ok = await claimPartnerInvite()
        if (!ok) {
          setLoading(false)
          setError('Não foi possível ligar a tua conta a esta empresa. O convite pode já ter sido usado.')
          return
        }
        await refreshProfile()
        setLoading(false)
        navigate('/dashboard')
        return
      }
      if (needsClassCode) {
        if (!classCode.trim()) { setError('Introduz o código da turma.'); return }
        setLoading(true)
        const { data: regResult } = await supabase.rpc('register_institutional_student', { p_class_code: classCode.trim(), p_email: email.trim() })
        if (!regResult?.ok) {
          setLoading(false)
          if (regResult?.reason === 'domain_mismatch') {
            setError(`O teu email tem de ser @${regResult.expected_domain} para entrar na turma de ${regResult.school_name}.`)
          } else {
            setError('Código de turma inválido. Verifica com o teu professor.')
          }
          return
        }
        await refreshProfile()
        setLoading(false)
        navigate(nextPath ?? '/novo')
        return
      }
      if (!inviteCode.trim()) { setError('Introduz o código de acesso.'); return }
      setLoading(true)
      const ok = await redeemInviteCode()
      if (!ok) {
        setLoading(false)
        setError('Código inválido, expirado ou já utilizado.')
        return
      }
      await refreshProfile()
      setLoading(false)
      navigate('/dashboard')
      return
    }

    if (!acceptedTerms) { setError('Tens de aceitar os Termos e a Política de Privacidade.'); return }
    if (!name.trim()) { setError('Introduz o teu nome.'); return }
    if (needsCompany && !company.trim()) { setError('Introduz o nome da empresa.'); return }
    if (needsSchool && !school.trim()) { setError('Introduz o nome da escola.'); return }
    if (needsInviteCode && !inviteCode.trim()) { setError('Introduz o código de acesso enviado pela Showo.'); return }
    if (needsClassCode && !classCode.trim()) { setError('Introduz o código da turma fornecido pelo professor.'); return }
    if (password.length < 6) { setError('A palavra-passe tem de ter pelo menos 6 caracteres.'); return }
    if (needsPhone && !phone) { setError('Introduz o teu número de telemóvel.'); return }
    if (needsPhone && !isValidPhoneNumber(phone)) { setError('Esse número não parece estar completo. Confirma e tenta de novo.'); return }

    // Validate email domain against class's school before creating account
    if (needsClassCode) {
      setLoading(true)
      const { data: validation } = await supabase.rpc('validate_class_email', { p_code: classCode.trim(), p_email: email.trim() })
      if (!validation?.valid) {
        setLoading(false)
        if (validation?.reason === 'class_not_found') {
          setError('Código de turma inválido. Verifica com o teu professor.')
        } else if (validation?.reason === 'domain_mismatch') {
          setError(`O teu email tem de ser @${validation.expected_domain} para entrar na turma de ${validation.school_name}.`)
        } else {
          setError('Código de turma inválido.')
        }
        return
      }
    }

    setLoading(true)
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // Sem isto, quem confirma clicando no link do email (não no mesmo
        // separador onde ficou à espera) caía no site URL por omissão ("/"),
        // que manda logo para /dashboard sem olhar a projetos — ao contrário
        // de quem entra por Google, que passa sempre por /welcome e vai para
        // /novo se ainda não tiver nenhum. /welcome funciona para qualquer
        // conta nova, não só Google: sem intent nem flag de role por
        // escolher, segue direto para goToDashboardOrNovo().
        emailRedirectTo: `${window.location.origin}/welcome`,
        data: {
          full_name: name.trim(),
          company: needsCompany ? company.trim() : null,
          school: needsSchool ? school.trim() : null,
          pending_occupation: needsOccupation ? occupation : null,
          account_type: needsClassCode ? 'school' : 'individual',
          pending_class_code: needsClassCode ? classCode.trim() : null,
          pending_invite_code: needsInviteCode ? inviteCode.trim() : null,
          pending_school: needsSchool ? school.trim() : null,
          pending_partner_token: isPartnerFlow ? partnerToken : null,
          pending_phone: phone || null,
          // Capturados já aqui (não depois) porque sobrevivem em user_metadata
          // mesmo que a confirmação de email demore. Lidos do localStorage
          // (gravado na primeira página vista, em App.jsx) e não de
          // document.referrer/da URL atual — quem navegou dentro do Showo antes
          // de chegar aqui já perdeu os dois.
          pending_signup_referrer: localStorage.getItem('showo_referrer') || document.referrer || 'direct',
          pending_signup_utm_source: localStorage.getItem('showo_utm_source') || new URLSearchParams(window.location.search).get('utm_source') || null,
        },
      },
    })
    if (err) {
      setLoading(false)
      console.error('signUp failed:', err)
      const msg = (err.message || '').toLowerCase()
      if (msg.includes('already registered') || msg.includes('already been registered')) {
        setError('Este email já está registado. Tenta entrar.')
      } else if (msg.includes('rate limit') || err.status === 429) {
        setError('Demasiados registos deste dispositivo. Aguarda alguns minutos e tenta novamente.')
      } else if (msg.includes('password')) {
        setError('A palavra-passe não cumpre os requisitos. Usa pelo menos 6 caracteres.')
      } else if (msg.includes('database error') || msg.includes('saving new user')) {
        setError('Erro ao criar a conta no servidor. Já estamos a ver — tenta com Google ou daqui a pouco.')
      } else {
        setError(err.message || 'Algo correu mal. Tenta novamente.')
      }
      return
    }

    // Supabase devolve um "utilizador" sem identities quando o email já
    // existe (anti-enumeração). Sem isto, a pessoa ia para "verifica o
    // teu email" e ficava à espera de um email que nunca chega.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setLoading(false)
      setError('Este email já está registado. Tenta entrar.')
      return
    }

    // Email confirmation required — show "check your email" screen
    if (!data?.session) {
      setLoading(false)
      setConfirmationPending(true)
      return
    }

    // Session exists (e.g. autoconfirm on or OAuth) — process immediately
    await finishAccountSetup()
  }

  // ── Auto-login quando a confirmação chega por outro dispositivo ──
  // O PC fica no ecrã "Verifica o teu email" sem sessão própria. Se a
  // pessoa confirma pelo telemóvel, esse dispositivo é que fica autenticado
  // — este separador não sabe, a não ser que pergunte. Enquanto o ecrã
  // estiver visível, pergunta de vez em quando (função pública com
  // rate-limit, só devolve um boolean) e, assim que vier confirmado, entra
  // sozinho com o email/password que já tem em memória desde o submit.
  useEffect(() => {
    if (!confirmationPending) return

    let cancelled = false
    let attempts = 0
    let running = false
    const MAX_ATTEMPTS = 150 // ~12 min a cada 5s

    async function check() {
      if (cancelled || running) return
      running = true
      try {
        // Se este mesmo browser já ficou com sessão (ex: confirmou noutro
        // separador), avança já sem passar pela função de polling.
        const { data: { session } } = await supabase.auth.getSession()
        let confirmed = !!session
        if (!confirmed) {
          const { data } = await supabase.rpc('check_email_confirmed', { p_email: email })
          confirmed = !!data
        }
        if (!confirmed || cancelled) return

        clearInterval(interval)
        window.removeEventListener('focus', check)
        document.removeEventListener('visibilitychange', onVis)
        if (!session) {
          const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password })
          if (signInErr || cancelled) return
        }
        await finishAccountSetup()
      } finally {
        running = false
      }
    }

    function onVis() { if (document.visibilityState === 'visible') check() }

    // Verifica logo (a pessoa pode voltar ao PC já com o email confirmado),
    // depois a cada 5s, e sempre que o separador volta a ficar visível ou
    // ganha foco — é aí que a pessoa vem confirmar no telemóvel e volta.
    check()
    const interval = setInterval(() => {
      attempts++
      if (attempts > MAX_ATTEMPTS) { clearInterval(interval); return }
      check()
    }, 5000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', onVis)

    return () => {
      cancelled = true
      clearInterval(interval)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', onVis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmationPending])

  const selectedRole = ROLES.find(r => r.id === role)
  // Cor do papel só entra nos botões da Versão Escola (azul para aluno
  // institucional, verde para professor) — Individual mantém-se a preto,
  // como sempre foi.
  const roleAccent = (role === 'aluno_institucional' || role === 'professor') ? selectedRole?.color : null

  return (
    <div className="auth-shell">
      <style>{`
        @media (min-width: 601px) { body { padding-left: 0 !important; } .sidebar { display: none !important; } }
        .auth-shell { min-height: 100vh; display: flex; background: var(--color-bg); font-family: inherit; }
        .auth-side {
          position: relative; overflow: hidden;
          flex: 0 0 42%; display: flex; align-items: center; justify-content: flex-start;
          padding: 0 0 0 64px; background: #141414;
          border-right: 1px solid rgba(255,255,255,0.09);
        }
        .auth-side-content {
          position: relative; z-index: 3;
          display: flex; flex-direction: column; align-items: flex-start; gap: 22px;
          text-align: left;
        }
        .auth-side-mark { width: 72px; height: auto; display: block; }
        .auth-side-phrase {
          font-family: var(--font-heading); font-weight: 400;
          font-size: clamp(22px, 2.6vw, 36px); line-height: 1.3;
          letter-spacing: -0.5px; color: #fff; margin: 0;
          white-space: nowrap; text-align: left;
          animation: auth-phrase-fade 0.6s ease;
        }
        @keyframes auth-phrase-fade {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .auth-side-highlight {
          background: var(--color-text); color: var(--color-bg);
          padding: 2px 10px 9px; border-radius: 0 0 14px 14px;
          display: inline-block;
        }
        .auth-side-letter {
          display: inline-block;
          animation: auth-letter-rise 0.45s ease both;
        }
        @keyframes auth-letter-rise {
          from { opacity: 0; transform: translateY(60%); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .auth-main { flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px 16px; }
        .auth-card { width: 100%; max-width: 420px; }
        .auth-input,
        body.light .auth-input {
          flex: 1; width: 100%; background: transparent !important; border: none;
          color: var(--color-text); font-size: 16px; outline: none; font-family: inherit;
          padding: 11px 0; box-sizing: border-box;
        }
        .auth-field-wrap {
          display: flex; align-items: center; gap: 10px;
          border: 1.5px solid var(--color-border); border-radius: 10px;
          padding: 0 14px;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .auth-submit {
          box-shadow: 0 1px 2px rgba(0,0,0,0.06);
          transition: opacity 0.15s, transform 0.1s var(--ease-out, ease-out), box-shadow 0.15s;
        }
        .auth-submit:hover:not(:disabled) { opacity: 0.88; box-shadow: 0 4px 14px rgba(0,0,0,0.14); }
        .auth-submit:active:not(:disabled) { transform: scale(0.96); }
        .role-card:active { transform: scale(0.98); }
        .auth-icon-btn {
          background: none; border: none; cursor: pointer;
          padding: 13px; margin: -13px -13px -13px 0;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          transition: color 0.15s, transform 0.1s var(--ease-out, ease-out);
        }
        .auth-icon-btn:active { transform: scale(0.96); }
        .auth-eye-stack { position: relative; width: 18px; height: 18px; display: inline-block; }
        .auth-eye-icon {
          position: absolute; inset: 0;
          opacity: 0; transform: scale(0.25); filter: blur(4px);
          transition: opacity 0.2s cubic-bezier(0.2,0,0,1), transform 0.2s cubic-bezier(0.2,0,0,1), filter 0.2s cubic-bezier(0.2,0,0,1);
        }
        .auth-eye-icon.is-visible { opacity: 1; transform: scale(1); filter: blur(0px); }
        .auth-ghost-btn {
          border: 1px solid transparent !important; border-radius: 6px;
          transition: border-color 0.15s, opacity 0.15s;
        }
        @media (hover: hover) {
          .auth-ghost-btn:hover { border-color: var(--color-border) !important; opacity: 1 !important; }
        }
        .auth-input:-webkit-autofill,
        .auth-input:-webkit-autofill:hover,
        .auth-input:-webkit-autofill:focus {
          -webkit-text-fill-color: var(--color-text) !important;
          -webkit-box-shadow: 0 0 0 1000px var(--color-bg) inset !important;
          box-shadow: 0 0 0 1000px var(--color-bg) inset !important;
          caret-color: var(--color-text) !important;
          transition: background-color 9999s ease-in-out 0s;
        }
        .role-card { transition: border-color 0.15s, color 0.15s; cursor: pointer; }
        @media (max-width: 860px) {
          .auth-side { display: none; }
        }
        /* Em pilar no telemóvel — duas colunas apertava demais os subtítulos
           ("Tenho código de turma", "Gerir turmas e alunos") em ecrãs
           normais, não só nos muito estreitos que o 350px cobria. */
        @media (max-width: 600px) { .register-role-grid { grid-template-columns: 1fr !important; } }
      `}</style>

      <AuthSidePanel phrases={REGISTER_PHRASES} />

      <div className="auth-main">
        <div className="auth-card">
          <div
            className="auth-main-logo"
            style={{ marginBottom: 36, display: 'flex', justifyContent: 'center' }}
          >
            <img
              src={theme === 'light' ? '/lightmode_icon_logo.png' : '/darkmode_icon_logo.png'}
              alt="Showo"
              style={{ height: 32, width: 'auto', cursor: 'pointer', objectFit: 'contain' }}
              onClick={() => navigate('/')}
            />
          </div>

          {confirmationPending ? (
            /* ── EMAIL CONFIRMATION PENDING ──
               Reduzido ao essencial: ícone, título, para onde foi o email,
               e a única ação que importa (reenviar). O resto (spam, texto
               a repetir o que o título já diz) só acrescentava ruído. */
            <div style={{ textAlign: 'center', padding: '16px 0' }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
                <Mail size={20} style={{ color: C.muted }} />
              </div>
              <h1 style={{ color: C.text, fontSize: 21, fontWeight: 400, fontFamily: 'var(--font-heading)', margin: '0 0 8px', letterSpacing: '-0.4px' }}>
                Verifica o teu email
              </h1>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, margin: '0 0 14px' }}>
                Enviámos um link para <strong style={{ color: C.text }}>{email}</strong>
              </p>
              <p style={{ color: C.muted, fontSize: 12.5, lineHeight: 1.5, margin: '0 0 22px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--color-success)', flexShrink: 0, animation: 'reg-pulse 1.6s ease-in-out infinite' }} />
                Podes confirmar no telemóvel. Esta página avança sozinha.
              </p>
              <style>{`@keyframes reg-pulse{0%,100%{opacity:.35}50%{opacity:1}}`}</style>
              {resendState === 'sent' ? (
                <p style={{ color: 'var(--color-success)', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Check size={14} /> Novo email enviado
                </p>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    setResendState('sending')
                    await supabase.auth.resend({ type: 'signup', email })
                    setResendState('sent')
                  }}
                  disabled={resendState === 'sending'}
                  style={{
                    background: 'transparent', border: '1px solid var(--color-border)',
                    borderRadius: 9, padding: '10px 20px',
                    color: C.text, fontSize: 13, fontWeight: 600,
                    cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  {resendState === 'sending' ? 'A enviar...' : 'Reenviar email'}
                </button>
              )}
            </div>
          ) : step === 'category' ? (
            /* ── STEP 1: categoria de conta ── */
            <>
              <h1 style={{ color: C.text, fontSize: 22, fontWeight: 400, fontFamily: 'var(--font-heading)', margin: '0 0 28px', letterSpacing: '-0.4px', textAlign: 'center' }}>
                Como vais usar o Showo?
              </h1>

              {partnerToken && partnerInvite === 'invalid' && (
                <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, padding: '10px 14px', marginBottom: 20, color: C.error, fontSize: 13 }}>
                  Este link de convite não é válido. Pede ao professor um novo link.
                </div>
              )}
              {partnerToken && partnerInvite?.already_claimed && (
                <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, padding: '10px 14px', marginBottom: 20, color: C.text, fontSize: 13 }}>
                  Este convite já foi usado para criar uma conta. Se já tens conta, <Link to="/login" style={{ color: C.blue }}>entra aqui</Link>.
                </div>
              )}

              {/* Três divisões — Individual / Escola / Empresa. Um estado só
                  (selecionado ou não), neutro, sem cor por categoria. */}
              <div className="register-role-grid" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginBottom: 28 }}>
                {CATEGORIES.map(cat => (
                  <div
                    key={cat.id}
                    className="role-card"
                    onClick={() => selectCategory(cat.id)}
                    style={{
                      border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: '16px',
                      display: 'flex', alignItems: 'center', gap: 12,
                      opacity: cat.disabled ? 0.45 : 1,
                      cursor: cat.disabled ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <span style={{ color: C.muted, display: 'flex', flexShrink: 0 }}>{cat.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>
                        {cat.label}{cat.disabled && ' — brevemente'}
                      </div>
                      {cat.sub && <div style={{ fontSize: 12, color: C.muted, fontWeight: 400 }}>{cat.sub}</div>}
                    </div>
                    {!cat.disabled && <ArrowLeft size={16} style={{ color: C.muted, transform: 'rotate(180deg)', flexShrink: 0 }} />}
                  </div>
                ))}
              </div>
            </>

          ) : step === 'role' ? (
            /* ── STEP 2: papel dentro da categoria ── */
            <>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
                <button
                  className="auth-ghost-btn"
                  onClick={() => { setStep('category'); setRole('') }}
                  style={{
                    background: 'none', color: C.text, cursor: 'pointer', fontFamily: 'var(--font-heading)',
                    fontSize: 20, fontWeight: 400, letterSpacing: '-0.4px',
                    padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 8,
                  }}
                >
                  <ArrowLeft size={16} style={{ opacity: 0.6 }} />
                  {selectedCategory?.label}
                </button>
              </div>

              <div className="register-role-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 28 }}>
                {ROLES.filter(r => selectedCategory?.roleIds.includes(r.id)).map(r => {
                  const selected = role === r.id
                  return (
                    <div
                      key={r.id}
                      className="role-card"
                      onClick={() => setRole(r.id)}
                      style={{
                        border: `1.5px solid ${selected ? r.color : C.border}`,
                        borderRadius: 8, padding: '14px',
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        gap: 3, textAlign: 'center', cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ color: selected ? r.color : C.muted, display: 'flex', alignItems: 'center' }}>{r.icon}</span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: selected ? r.color : C.text }}>{r.label}</span>
                      </div>
                    </div>
                  )
                })}
              </div>

              <button
                onClick={() => { if (role) setStep('identity') }}
                disabled={!role}
                className="auth-submit"
                style={{
                  width: '100%',
                  background: role ? selectedRole?.color : 'var(--color-border)',
                  color: role ? '#fff' : C.muted, border: 'none', borderRadius: 10, padding: '12px 0',
                  fontSize: 15, fontWeight: 700, cursor: role ? 'pointer' : 'not-allowed',
                  fontFamily: 'inherit',
                }}
              >
                {role ? `Continuar como ${selectedRole?.label}` : 'Escolhe um papel'}
              </button>
            </>

          ) : step === 'identity' ? (
            /* ── STEP 3: nome e email (+ campos do papel) ── */
            <>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
                {!isPartnerFlow && !autoRole ? (
                  <button
                    className="auth-ghost-btn"
                    onClick={() => { setError(''); setStep(selectedCategory?.roleIds.length > 1 ? 'role' : 'category') }}
                    style={{ background: 'none', color: C.muted, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 7 }}
                  >
                    <ArrowLeft size={13} style={{ opacity: 0.6 }} />
                    <span style={{ color: C.text, display: 'flex', alignItems: 'center', transform: 'scale(0.85)' }}>{selectedRole?.icon}</span>
                    {selectedRole?.label}
                  </button>
                ) : (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.text, fontSize: 13, fontWeight: 700 }}>
                    <span style={{ display: 'flex', alignItems: 'center', transform: 'scale(0.85)' }}>{selectedRole?.icon}</span>
                    {selectedRole?.label}
                  </span>
                )}
              </div>

              {isPartnerFlow && (
                <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, padding: '10px 14px', marginBottom: 20, color: C.text, fontSize: 13, lineHeight: 1.5 }}>
                  Foste convidado como parceiro de estágio de <strong>{partnerInvite.name}</strong>. Ao criar conta vais ver os alunos que o professor já assinalou como interessados.
                </div>
              )}

              <h1 style={{ color: C.text, fontSize: 22, fontWeight: 400, fontFamily: 'var(--font-heading)', margin: '0 0 24px', letterSpacing: '-0.5px', textAlign: 'center' }}>
                Os teus dados
              </h1>

              <GoogleButton
                label="Continuar com Google"
                intent={role ? { role, category, classCode: classCode.trim() || null, school: school.trim() || null, inviteCode: inviteCode.trim() || null } : undefined}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0' }}>
                <div style={{ flex: 1, height: 1, background: C.border }} />
                <span style={{ fontSize: 12, color: 'var(--color-text-tertiary)', fontWeight: 600 }}>ou</span>
                <div style={{ flex: 1, height: 1, background: C.border }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                <Field label={role === 'empresa' ? 'Nome do responsável' : 'O teu nome'}>
                  <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: João Silva" required />
                </Field>
                {needsCompany && (
                  <Field label="Nome da empresa">
                    <Input value={company} onChange={e => setCompany(e.target.value)} placeholder="Ex: Google, NOS, Altice..." required />
                  </Field>
                )}
                {needsSchool && (
                  <Field label="Nome da escola">
                    <Input value={school} onChange={e => setSchool(e.target.value)} placeholder="Ex: Escola Secundária de..." required />
                  </Field>
                )}
                {needsInviteCode && (
                  <Field label="Código de acesso">
                    <Input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="Código enviado pela Showo" required />
                  </Field>
                )}
                {needsClassCode && (
                  <Field label="Código da turma">
                    <Input value={classCode} onChange={e => setClassCode(e.target.value.toUpperCase())} placeholder="Ex: ABC123" required />
                  </Field>
                )}
                {needsOccupation && (
                  <Field label={<>O que fazes?<span style={{ color: 'var(--color-error)', marginLeft: 2 }}>*</span></>}>
                    <Select
                      value={occupation}
                      onChange={setOccupation}
                      options={OCCUPATIONS}
                      placeholder="Seleciona uma opção"
                      required
                      inputStyle={{ background: 'transparent', fontSize: 16, padding: '11px 36px 11px 14px' }}
                    />
                  </Field>
                )}
                <Field label="Email">
                  <Input
                    type="email"
                    value={email}
                    onChange={e => { setEmail(e.target.value); checkEmailDomain(e.target.value) }}
                    placeholder="tu@email.com"
                    required
                  />
                  {detectedOrg && (
                    <div style={{
                      marginTop: 8, display: 'flex', alignItems: 'center', gap: 8,
                      background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)',
                      borderRadius: 8, padding: '8px 12px', fontSize: 13, color: C.text,
                    }}>
                      <DiplomaIcon size={14} />
                      <span>Conta escolar — <strong>{detectedOrg.name}</strong></span>
                    </div>
                  )}
                  {emailTypoSuggestion && (
                    <div style={{ marginTop: 8, fontSize: 13, color: C.muted }}>
                      Querias dizer{' '}
                      <button
                        type="button"
                        onClick={() => {
                          const fixed = `${email.split('@')[0]}@${emailTypoSuggestion}`
                          setEmail(fixed)
                          setEmailTypoSuggestion(null)
                        }}
                        style={{ background: 'none', border: 'none', padding: 0, color: C.blue, fontWeight: 600, cursor: 'pointer', fontSize: 13, textDecoration: 'underline' }}
                      >
                        {email.split('@')[0]}@{emailTypoSuggestion}
                      </button>
                      ?
                    </div>
                  )}
                </Field>

                {error && (
                  <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '10px 14px', color: C.error, fontSize: 14 }}>
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setError('')
                    if (!name.trim()) { setError('Introduz o teu nome.'); return }
                    if (needsCompany && !company.trim()) { setError('Introduz o nome da empresa.'); return }
                    if (needsSchool && !school.trim()) { setError('Introduz o nome da escola.'); return }
                    if (needsInviteCode && !inviteCode.trim()) { setError('Introduz o código de acesso enviado pela Showo.'); return }
                    if (needsClassCode && !classCode.trim()) { setError('Introduz o código da turma fornecido pelo professor.'); return }
                    if (needsOccupation && !occupation) { setError('Seleciona o que fazes.'); return }
                    if (!email.trim()) { setError('Introduz o teu email.'); return }
                    setStep('security')
                  }}
                  className="auth-submit"
                  style={{
                    width: '100%', background: roleAccent || C.text, color: roleAccent ? '#fff' : C.bg, border: 'none',
                    borderRadius: 10, padding: '12px 0', fontSize: 15, fontWeight: 700,
                    cursor: 'pointer', fontFamily: 'inherit', marginTop: 4,
                  }}
                >
                  Continuar
                </button>
              </div>
            </>

          ) : (
            /* ── STEP 4: palavra-passe + telemóvel (só no fluxo por email —
               quem entra por Google nunca chega aqui, o telemóvel fica só
               para o PhoneGate depois do login). ── */
            <>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
                {!isPartnerFlow && !accountCreated ? (
                  <button
                    className="auth-ghost-btn"
                    onClick={() => { setError(''); setStep('identity') }}
                    style={{ background: 'none', color: C.muted, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 7 }}
                  >
                    <ArrowLeft size={13} style={{ opacity: 0.6 }} />
                    <span style={{ color: C.text, display: 'flex', alignItems: 'center', transform: 'scale(0.85)' }}>{selectedRole?.icon}</span>
                    {selectedRole?.label}
                  </button>
                ) : (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.text, fontSize: 13, fontWeight: 700 }}>
                    <span style={{ display: 'flex', alignItems: 'center', transform: 'scale(0.85)' }}>{selectedRole?.icon}</span>
                    {selectedRole?.label}
                  </span>
                )}
              </div>

              {isPartnerFlow && (
                <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, padding: '10px 14px', marginBottom: 20, color: C.text, fontSize: 13, lineHeight: 1.5 }}>
                  Foste convidado como parceiro de estágio de <strong>{partnerInvite.name}</strong>. Ao criar conta vais ver os alunos que o professor já assinalou como interessados.
                </div>
              )}

              <h1 style={{ color: C.text, fontSize: 22, fontWeight: 400, fontFamily: 'var(--font-heading)', margin: '0 0 24px', letterSpacing: '-0.5px', textAlign: 'center' }}>
                {accountCreated ? (isPartnerFlow ? 'Só falta ligar à empresa' : 'Só falta o código') : 'Palavra-passe'}
              </h1>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                {accountCreated ? (
                  isPartnerFlow ? (
                    <p style={{ color: C.muted, fontSize: 14, margin: 0 }}>
                      A tua conta foi criada. Carrega no botão abaixo para tentar ligar-te a <strong style={{ color: C.text }}>{partnerInvite.name}</strong> novamente.
                    </p>
                  ) : needsClassCode ? (
                    <Field label="Código da turma">
                      <Input value={classCode} onChange={e => setClassCode(e.target.value.toUpperCase())} placeholder="Ex: ABC123" required />
                    </Field>
                  ) : (
                    <Field label="Código de acesso">
                      <Input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="Código enviado pela Showo" required />
                    </Field>
                  )
                ) : (
                  <>
                    <Field label="Palavra-passe">
                      <Input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" required />
                    </Field>
                    {needsPhone && (
                      <Field label="Telemóvel">
                        <PhoneInput
                          value={phone}
                          onChange={setPhone}
                          wrapClassName="auth-field-wrap"
                          inputClassName="auth-input"
                          selectStyle={{
                            background: 'transparent', border: 'none', boxShadow: 'none',
                            color: 'var(--color-text)', padding: '11px 32px 11px 0',
                            borderRight: '1.5px solid var(--color-border)', borderRadius: 0,
                          }}
                        />
                      </Field>
                    )}
                  </>
                )}

                {!accountCreated && (
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
                    <input
                      type="checkbox" checked={acceptedTerms}
                      onChange={e => setAcceptedTerms(e.target.checked)}
                      style={{ marginTop: 2, accentColor: C.blue, width: 16, height: 16, flexShrink: 0 }}
                    />
                    <span>
                      Li e aceito os <Link to="/termos" style={{ color: C.blue }}>Termos de Utilização</Link> e a <Link to="/privacidade" style={{ color: C.blue }}>Política de Privacidade</Link>.
                      {' '}Se tens menos de 13 anos, confirma que tens o consentimento do teu encarregado de educação.
                    </span>
                  </label>
                )}

                {error && (
                  <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '10px 14px', color: C.error, fontSize: 14 }}>
                    {error}
                  </div>
                )}

                <button
                  type="submit" disabled={loading}
                  className="auth-submit"
                  style={{
                    background: loading ? 'var(--color-border)' : (roleAccent || C.text),
                    color: loading ? C.muted : (roleAccent ? '#fff' : C.bg), border: 'none',
                    borderRadius: 10, padding: '12px 0', fontSize: 15, fontWeight: 700,
                    cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit', marginTop: 4,
                  }}
                >
                  {loading ? 'A verificar…' : accountCreated ? (isPartnerFlow ? 'Tentar novamente' : 'Confirmar código') : 'Criar conta'}
                </button>
              </form>
            </>
          )}

          <p style={{ textAlign: 'center', color: C.muted, fontSize: 14, marginTop: 24 }}>
            Já tens conta?{' '}
            <Link to={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'} style={{ color: C.blue, textDecoration: 'none', fontWeight: 700 }}>Entrar</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
