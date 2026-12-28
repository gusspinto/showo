import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { trackEvent } from '../lib/analytics'
import './AuditoriaPortfolio.css'

const TIMER_SECONDS = 6 * 60
const VERIFY_MS = 10000
const RECHECK_MS = 10000
const STORAGE_KEY = 'ap_deadline_at'
const MIN_TEXT_LENGTH = 200

function readDeadline() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const n = raw ? parseInt(raw, 10) : NaN
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function writeDeadline(ts) {
  try {
    localStorage.setItem(STORAGE_KEY, String(ts))
  } catch {
    // ok
  }
}

function secondsUntil(ts) {
  return Math.max(0, Math.round((ts - Date.now()) / 1000))
}

function formatTime(s) {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}

function resultPath(auditId) {
  return '/auditoria-portfolio/resultado?id=' + auditId
}

export default function AuditoriaPortfolio() {
  const [email, setEmail] = useState('')
  const [text, setText] = useState('')
  const [pdfError, setPdfError] = useState(null)
  const [pdfLoading, setPdfLoading] = useState(false)
  const [registerUrl, setRegisterUrl] = useState(null)
  const [alreadyUsedUrl, setAlreadyUsedUrl] = useState(null)

  // idle | verifying | sending | sent | error | expired | rechecking
  const deadlineRef = useRef(null)
  if (deadlineRef.current === null) {
    const stored = readDeadline()
    deadlineRef.current = stored ?? Date.now() + TIMER_SECONDS * 1000
    if (!stored) writeDeadline(deadlineRef.current)
  }
  const initialSeconds = secondsUntil(deadlineRef.current)
  const [status, setStatus] = useState(initialSeconds <= 0 ? 'expired' : 'idle')
  const [seconds, setSeconds] = useState(initialSeconds)
  const [cycle, setCycle] = useState(1)
  const [errorMsg, setErrorMsg] = useState(null)
  const intervalRef = useRef(null)
  const viewTracked = useRef(false)

  useEffect(() => {
    if (!viewTracked.current) {
      trackEvent('lead_magnet_viewed', { magnet: 'auditoria_portfolio' })
      viewTracked.current = true
    }
  }, [])

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      const remaining = secondsUntil(deadlineRef.current)
      setSeconds(remaining)
      if (remaining <= 0 && status === 'idle') {
        setStatus('expired')
      }
    }, 1000)
    return () => clearInterval(intervalRef.current)
  }, [status])

  function recheckAccess() {
    trackEvent('lead_magnet_recheck_clicked', { cycle })
    setStatus('rechecking')
    setTimeout(() => {
      const next = Date.now() + TIMER_SECONDS * 1000
      deadlineRef.current = next
      writeDeadline(next)
      setSeconds(TIMER_SECONDS)
      setCycle((c) => c + 1)
      setStatus('idle')
    }, RECHECK_MS)
  }

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPdfError(null)
    setPdfLoading(true)
    try {
      const pdfjsLib = (await import('../lib/pdfjs')).default
      const buf = await file.arrayBuffer()
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise
      let full = ''
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        full += content.items.map((it) => it.str).join(' ') + '\n'
      }
      const extracted = full.trim()
      if (!extracted) {
        setPdfError('Não foi possível extrair texto deste PDF. Pode ser uma imagem digitalizada, cola o texto manualmente.')
        return
      }
      setText(extracted)
    } catch {
      setPdfError('Não foi possível ler este PDF. Tenta outro ficheiro ou cola o texto manualmente.')
    } finally {
      setPdfLoading(false)
    }
  }

  async function submitAudit(cleanEmail, cleanText) {
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('submit-portfolio-audit', {
        body: { email: cleanEmail, inputText: cleanText },
      })
      if (fnErr) {
        let body = null
        try { body = await fnErr.context?.json?.() } catch { /* ignore */ }
        const errMsg = new Error(body?.error || data?.error || 'internal')
        errMsg.auditId = body?.auditId ?? data?.auditId ?? null
        throw errMsg
      }
      if (data?.error) {
        const errMsg = new Error(data.error)
        errMsg.auditId = data.auditId ?? null
        throw errMsg
      }
      if (!data?.auditId) throw new Error('internal')

      const nextPath = resultPath(data.auditId)
      trackEvent('lead_magnet_submitted', { magnet: 'auditoria_portfolio', cycle })
      setRegisterUrl(
        `/register?next=${encodeURIComponent(nextPath)}&utm_source=lead_magnet&utm_campaign=auditoria_portfolio`
      )
      setStatus('sent')
    } catch (err) {
      if (err.message === 'already_used') {
        const nextPath = resultPath(err.auditId ?? '')
        setAlreadyUsedUrl(
          `/login?next=${encodeURIComponent(nextPath)}&utm_source=lead_magnet&utm_campaign=auditoria_portfolio`
        )
        setStatus('already_used')
        return
      }
      if (err.message === 'invalid_email') {
        setErrorMsg('Este email não parece válido.')
      } else if (err.message === 'text_too_short') {
        setErrorMsg(`O texto é demasiado curto. Precisamos de pelo menos ${MIN_TEXT_LENGTH} caracteres para analisar a sério.`)
      } else if (err.message === 'rate_limited') {
        setErrorMsg('Demasiados pedidos. Espera um pouco e tenta outra vez.')
      } else {
        setErrorMsg('Não foi possível gerar a análise. Tenta outra vez.')
      }
      setStatus('idle')
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (status === 'verifying' || status === 'sending' || seconds === 0) return
    setErrorMsg(null)
    const cleanEmail = email.trim()
    const cleanText = text.trim()
    if (cleanText.length < MIN_TEXT_LENGTH) {
      setErrorMsg(`O texto é demasiado curto. Precisamos de pelo menos ${MIN_TEXT_LENGTH} caracteres para analisar a sério (tens ${cleanText.length}).`)
      return
    }
    setStatus('verifying')
    setTimeout(() => {
      setStatus('sending')
      submitAudit(cleanEmail, cleanText)
    }, VERIFY_MS)
  }

  const urgent = seconds <= 60 && seconds > 0

  return (
    <div className="ap-page">
      <div className="ap-card">
        <img src="/icon.png" alt="Showo" className="ap-logo" />
        <p className="ap-eyebrow">Acesso direto, fecha quando o tempo acabar</p>
        <h1 className="ap-title">Auditoria gratuita ao teu portefólio</h1>
        <p className="ap-subtitle">
          Cola o teu CV ou o "Sobre mim"/"Experiência" do LinkedIn, ou envia o
          PDF, e a IA diz-te exatamente o que está a deixar o teu perfil para
          trás, incluindo a frase mais fraca do que escreveste.
        </p>

        {status === 'sent' ? (
          <div className="ap-success">
            <p className="ap-success-main">A tua análise está pronta.</p>
            <a href={registerUrl} className="ap-cta-now">
              Criar conta e ver a análise completa
            </a>
          </div>
        ) : status === 'already_used' ? (
          <div className="ap-already-used">
            <p>Este email já tem uma análise feita. Só é possível uma análise gratuita por email.</p>
            <a href={alreadyUsedUrl} className="ap-cta-now">
              Entrar para ver a tua análise
            </a>
          </div>
        ) : status === 'verifying' || status === 'sending' ? (
          <div className="ap-verifying">
            <span className="ap-spinner" aria-hidden="true" />
            Estás na fila. A analisar o teu portefólio...
          </div>
        ) : status === 'rechecking' ? (
          <div className="ap-verifying">
            <span className="ap-spinner" aria-hidden="true" />
            Estás na fila. A verificar se já há acesso disponível...
          </div>
        ) : status === 'expired' ? (
          <div className="ap-expired">
            <p>O tempo acabou. Este acesso direto fechou.</p>
            <button type="button" className="ap-recheck" onClick={recheckAccess}>
              Verificar se já reabriu
            </button>
          </div>
        ) : (
          <form className="ap-form" onSubmit={handleSubmit}>
            <p className={`ap-timer ${urgent ? 'ap-timer-urgent' : ''}`}>
              Acesso disponível por {formatTime(seconds)}
            </p>
            <input
              type="email"
              required
              placeholder="o-teu-email@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ap-input"
            />
            <textarea
              required
              placeholder="Cola aqui o 'Sobre mim' e 'Experiência' do LinkedIn, ou o teu CV"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="ap-textarea"
              rows={8}
            />
            <div className="ap-pdf-row">
              <label className="ap-pdf-label">
                {pdfLoading ? 'A extrair texto do PDF...' : 'Ou envia o teu CV em PDF'}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfUpload}
                  disabled={pdfLoading}
                  className="ap-pdf-input"
                />
              </label>
            </div>
            {pdfError && <p className="ap-error">{pdfError}</p>}
            <p className="ap-privacy-note">
              Os teus dados são usados só para gerar esta análise. O texto que colaste é apagado assim que a análise fica pronta, e podes pedir para apagar o resto a qualquer momento.
            </p>
            <button type="submit" className="ap-submit" disabled={pdfLoading}>
              Quero a minha análise antes que feche
            </button>
            {errorMsg && <p className="ap-error">{errorMsg}</p>}
          </form>
        )}
      </div>
    </div>
  )
}
