import { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { claimAnonymousProjects } from '../lib/claimAnonymousProjects'
import { LetterIcon as Mail } from '@solar-icons/react/bold/letter'
import { CheckCircleIcon as Check } from '@solar-icons/react/bold/check-circle'
import { EyeIcon as EyeOpen } from '@solar-icons/react/bold/eye'
import { EyeClosedIcon as EyeClosed } from '@solar-icons/react/bold/eye-closed'
import AuthSidePanel from '../components/AuthSidePanel'
import GoogleButton from '../components/GoogleButton'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'

const C = {
  bg:          'var(--color-bg)',
  border:      'var(--color-border)',
  blue:        'var(--color-primary)',
  muted:       'var(--color-text-secondary)',
  text:        'var(--color-text)',
  error:       'var(--color-error)',
}

const LOGIN_PHRASES = [
  { lead: 'Mostra o que', highlight: 'fizeste.' },
  { lead: 'O teu trabalho,', highlight: 'não o teu CV.' },
  { lead: 'Continua a', highlight: 'construir.' },
]

function EyeIcon({ visible }) {
  return (
    <span className="auth-eye-stack">
      <EyeOpen size={18} className={`auth-eye-icon${visible ? "" : " is-visible"}`} />
      <EyeClosed size={18} className={`auth-eye-icon${visible ? " is-visible" : ""}`} />
    </span>
  )
}

function PasswordInput({ value, onChange, placeholder }) {
  const [show, setShow] = useState(false)
  const [focused, setFocused] = useState(false)
  return (
    <div className="auth-field-wrap" style={{ borderColor: focused ? C.blue : C.border, boxShadow: focused ? '0 0 0 3px var(--color-primary-subtle)' : 'none' }}>
      <input
        type={show ? 'text' : 'password'}
        value={value} onChange={onChange} required placeholder={placeholder}
        className="auth-input"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <button
        type="button" onClick={() => setShow(s => !s)}
        className="auth-icon-btn"
        style={{ color: show ? C.blue : C.muted }}
        tabIndex={-1}
      >
        <EyeIcon visible={show} />
      </button>
    </div>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const { user } = useAuth()
  /* Depois de entrar, voltar ao sítio de onde vieram (mesmo mecanismo do
     Register.jsx). Só aceitamos caminhos internos, para o ?next não poder
     ser usado como redirect aberto. */
  const rawNext = new URLSearchParams(location.search).get('next')
  const nextPath = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null

  // Já tens sessão? Não faz sentido ver o ecrã de login — troca direto para
  // a dashboard (ou para o ?next, se houver). Sem isto, mudar o URL para
  // /login à mão dava acesso ao formulário mesmo estando autenticado.
  useEffect(() => {
    if (user) navigate(nextPath ?? '/dashboard', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  // Guardado em localStorage para o botão do Google (OAuth sai e volta a
  // /welcome, perdendo a query string desta página) conseguir voltar ao
  // mesmo ?next depois de autenticar — mesmo padrão do Register.jsx.
  useEffect(() => {
    if (nextPath) localStorage.setItem('showo_post_auth_next', nextPath)
    else localStorage.removeItem('showo_post_auth_next')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextPath])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notConfirmed, setNotConfirmed] = useState(false)
  const [resendState, setResendState] = useState('idle') // 'idle' | 'sending' | 'sent'
  const [emailFocused, setEmailFocused] = useState(false)
  const startForgot = new URLSearchParams(location.search).get('forgot') === '1'
  const [mode, setMode] = useState(startForgot ? 'forgot' : 'login') // 'login' | 'forgot'
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSent, setForgotSent] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)

  async function handleForgotPassword(e) {
    e.preventDefault()
    if (!forgotEmail.trim()) return
    setForgotLoading(true)
    await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
      redirectTo: `${window.location.origin}/recuperar-password`,
    })
    setForgotLoading(false)
    // Always show success — don't reveal whether the email is registered
    setForgotSent(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setNotConfirmed(false)
    setLoading(true)

    // Fire both in parallel instead of gating sign-in behind the email-exists
    // check — the common case (correct credentials) then only waits on
    // signInWithPassword itself, instead of paying for both round trips back
    // to back on every login attempt.
    const methodsPromise = supabase.rpc('check_email_auth_methods', { p_email: email.trim() })
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)

    if (!err) {
      const { data: { user: loggedUser } } = await supabase.auth.getUser()
      if (loggedUser) claimAnonymousProjects(loggedUser.id)
      // Login por password nunca passa por /welcome, por isso não há quem
      // limpe a chave guardada acima — sem isto, um login futuro sem next
      // neste mesmo browser (ex: Google) seria empurrado para um destino
      // antigo e já sem relação.
      try { localStorage.removeItem('showo_post_auth_next') } catch { /* ignore */ }
      navigate(nextPath ?? '/dashboard')
      return
    }

    if (err.message?.toLowerCase().includes('email not confirmed')) {
      setNotConfirmed(true)
      return
    }

    // Wrong password or unknown account — usa a mesma mensagem para as duas
    // situações, para não revelar a quem tenta logins se um email tem ou não
    // conta (user enumeration). A exceção é a conta criada por Google, que
    // continua a ter mensagem própria porque ajuda o utilizador legítimo sem
    // expor mais do que a UI já expõe no ecrã de registo (login com Google).
    const { data: methods, error: emailCheckError } = await methodsPromise
    if (emailCheckError) {
      setError('Demasiadas tentativas. Aguarda um pouco e tenta novamente.')
    } else if (methods?.exists && !methods.has_password && methods.has_google) {
      setError('Esta conta foi criada com o Google. Entra com o Google, ou define uma palavra-passe em "Esqueceste-te da password?".')
    } else {
      setError('Email ou palavra-passe incorretos.')
    }
  }

  async function resendConfirmation() {
    setResendState('sending')
    await supabase.auth.resend({ type: 'signup', email })
    setResendState('sent')
  }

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
        .auth-side-mark { width: 160px; height: auto; display: block; }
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
        .auth-side-progress {
          position: absolute; left: 64px; right: 56px; bottom: 48px;
          display: flex; align-items: center; gap: 6px; z-index: 3;
        }
        .auth-side-seg {
          flex: 1; height: 2px; border-radius: 2px;
          background: rgba(255,255,255,0.18);
          transition: background 0.3s;
        }
        .auth-side-seg.filled { background: #4a93f9; }
        .auth-main { flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px 16px; }
        .auth-card { width: 100%; max-width: 380px; }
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
        .auth-input:-webkit-autofill,
        .auth-input:-webkit-autofill:hover,
        .auth-input:-webkit-autofill:focus {
          -webkit-text-fill-color: var(--color-text) !important;
          -webkit-box-shadow: 0 0 0 1000px var(--color-bg) inset !important;
          box-shadow: 0 0 0 1000px var(--color-bg) inset !important;
          caret-color: var(--color-text) !important;
          transition: background-color 9999s ease-in-out 0s;
        }
        .auth-ghost-btn {
          border: 1px solid transparent !important; border-radius: 6px;
          padding: 6px 10px !important; margin: -6px -10px;
          transition: border-color 0.15s, opacity 0.15s;
        }
        @media (hover: hover) {
          .auth-ghost-btn:hover { border-color: var(--color-border) !important; opacity: 1 !important; }
        }
        @media (max-width: 860px) {
          .auth-side { display: none; }
        }
      `}</style>

      <AuthSidePanel phrases={LOGIN_PHRASES} step={1} totalSteps={1} />

      <div className="auth-main">
        <div className="auth-card">
          <div className="auth-main-logo" style={{ marginBottom: 36, display: 'flex', justifyContent: 'center' }}>
            <img
              src={theme === 'light' ? '/lightmode_icon_logo.png' : '/darkmode_icon_logo.png'}
              alt="Showo"
              style={{ height: 32, width: 'auto', cursor: 'pointer', objectFit: 'contain' }}
              onClick={() => navigate('/')}
            />
          </div>

          {mode === 'forgot' ? (
            <>
              <h1 style={{ color: C.text, fontSize: 26, fontWeight: 400, fontFamily: 'var(--font-heading)', margin: '0 0 8px', letterSpacing: '-0.5px', textAlign: 'center' }}>Recuperar acesso</h1>
              <p style={{ color: C.muted, fontSize: 14, margin: '0 0 32px', textAlign: 'center' }}>Escreve o teu email, nós tratamos do resto</p>

              {forgotSent ? (
                <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: 10, padding: '16px 18px' }}>
                  <p style={{ margin: '0 0 6px', color: 'var(--color-success)', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Check size={14} /> Verifica o teu email
                  </p>
                  <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: 13, lineHeight: 1.5 }}>
                    Se existir uma conta com o email <strong style={{ color: C.text }}>{forgotEmail}</strong>, vais receber um link para repor a palavra-passe.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <label style={{ color: C.muted, fontSize: 13, fontWeight: 500 }}>Email</label>
                    <div className="auth-field-wrap" style={{ borderColor: C.border }}>
                      <input
                        type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} required placeholder="tu@email.com"
                        className="auth-input"
                      />
                    </div>
                  </div>
                  <button
                    type="submit" disabled={forgotLoading}
                    className="auth-submit"
                    style={{
                      background: forgotLoading ? 'var(--color-border)' : C.text,
                      color: forgotLoading ? C.muted : C.bg, border: 'none',
                      borderRadius: 10, padding: '12px 0', fontSize: 15, fontWeight: 700,
                      cursor: forgotLoading ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                    }}
                  >
                    {forgotLoading ? 'A enviar…' : 'Enviar link de recuperação'}
                  </button>
                </form>
              )}

              <p style={{ textAlign: 'center', color: C.muted, fontSize: 14, marginTop: 24 }}>
                <button
                  type="button"
                  className="auth-ghost-btn"
                  onClick={() => { setMode('login'); setForgotSent(false) }}
                  style={{ background: 'none', color: C.blue, fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  Voltar a entrar
                </button>
              </p>
            </>
          ) : (
          <>
          {/* "Entrar" como título repetia o botão logo a seguir — a mesma
              palavra duas vezes na mesma página. Fica só o subtítulo, que
              diz o que o botão não diz (o destino, não a ação). */}
          <p style={{ color: C.muted, fontSize: 15, margin: '0 0 28px', textAlign: 'center' }}>Acede ao teu painel de projetos</p>

          <GoogleButton />

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0' }}>
            <div style={{ flex: 1, height: 1, background: C.border }} />
            <span style={{ fontSize: 12, color: 'var(--color-text-tertiary)', fontWeight: 600 }}>ou</span>
            <div style={{ flex: 1, height: 1, background: C.border }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ color: C.muted, fontSize: 13, fontWeight: 500 }}>Email</label>
              <div className="auth-field-wrap" style={{ borderColor: emailFocused ? C.blue : C.border, boxShadow: emailFocused ? '0 0 0 3px var(--color-primary-subtle)' : 'none' }}>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="tu@email.com"
                  className="auth-input"
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ color: C.muted, fontSize: 13, fontWeight: 500 }}>Palavra-passe</label>
                <button
                  type="button"
                  className="auth-ghost-btn"
                  onClick={() => { setMode('forgot'); setForgotEmail(email) }}
                  style={{ background: 'none', color: 'var(--color-primary)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', opacity: 1 }}
                >
                  Esqueceste-te da password?
                </button>
              </div>
              <PasswordInput value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
            </div>

            {error && (
              <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '10px 14px', color: C.error, fontSize: 14 }}>
                {error}
              </div>
            )}

            {notConfirmed && (
              <div style={{ background: 'var(--color-bg-secondary, rgba(0,0,0,0.03))', border: '1px solid var(--color-border)', borderRadius: 10, padding: '14px 16px' }}>
                <p style={{ margin: '0 0 6px', color: C.text, fontSize: 14, fontWeight: 600 }}>
                  Confirma o teu email
                </p>
                <p style={{ margin: '0 0 12px', color: C.muted, fontSize: 13, lineHeight: 1.5 }}>
                  Enviámos um link de confirmação. Verifica a tua caixa de entrada (e o spam).
                </p>
                {resendState === 'sent' ? (
                  <p style={{ margin: 0, color: 'var(--color-success)', fontSize: 13, fontWeight: 500 }}>
                    Email reenviado.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={resendConfirmation}
                    disabled={resendState === 'sending' || !email}
                    style={{
                      background: 'transparent', border: 'none',
                      padding: 0, color: C.blue, fontSize: 13, fontWeight: 600,
                      cursor: email ? 'pointer' : 'default', fontFamily: 'inherit',
                      textDecoration: 'underline',
                    }}
                  >
                    {resendState === 'sending' ? 'A enviar...' : 'Reenviar email'}
                  </button>
                )}
              </div>
            )}

            {/* Invertido em vez de azul — o mesmo tom que o herói da home já
                usa nos botões Google/email: var(--color-text) sobre
                var(--color-bg), não #fff, porque esta página segue o tema
                (o herói não, é sempre escuro). */}
            <button
              type="submit" disabled={loading}
              className="auth-submit"
              style={{
                background: loading ? 'var(--color-border)' : C.text,
                color: loading ? C.muted : C.bg, border: 'none',
                borderRadius: 10, padding: '12px 0', fontSize: 15, fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                marginTop: 4,
              }}
            >
              {loading ? 'A entrar…' : 'Entrar'}
            </button>
          </form>

          <p style={{ textAlign: 'center', color: C.muted, fontSize: 14, marginTop: 24 }}>
            Não tens conta?{' '}
            <Link to={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'} style={{ color: C.blue, textDecoration: 'none', fontWeight: 500 }}>Regista-te</Link>
          </p>
          </>
          )}
        </div>
      </div>
    </div>
  )
}
