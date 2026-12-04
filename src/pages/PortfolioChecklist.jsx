import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { trackEvent } from '../lib/analytics'
import './PortfolioChecklist.css'

const TIMER_SECONDS = 6 * 60
const VERIFY_MS = 10000
const RECHECK_MS = 10000
const STORAGE_KEY = 'pfc_deadline_at'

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

const MISTAKES = [
  'Começa pelo "Sobre mim" em vez do projeto',
  'Não tem nenhum número ou resultado',
  'Lista tecnologias sem dizer porquê as escolheu',
  'Zero imagens do produto a funcionar',
  'Não menciona nenhum desafio real',
  'Não se sabe o que a pessoa fez, só "nós fizemos"',
  'Não dá para experimentar nada, link morto',
]

function formatTime(s) {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export default function PortfolioChecklist() {
  const [email, setEmail] = useState('')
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
  const intervalRef = useRef(null)
  const viewTracked = useRef(false)

  useEffect(() => {
    if (!viewTracked.current) {
      trackEvent('lead_magnet_viewed', { magnet: 'portfolio_checklist' })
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

  async function sendLeadMagnet(cleanEmail) {
    try {
      const { error } = await supabase.functions.invoke('send-lead-magnet', {
        body: { email: cleanEmail },
      })
      if (error) throw error
      trackEvent('lead_magnet_submitted', { magnet: 'portfolio_checklist', cycle })
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (status === 'verifying' || status === 'sending' || seconds === 0) return
    const cleanEmail = email.trim()
    setStatus('verifying')
    setTimeout(() => {
      setStatus('sending')
      sendLeadMagnet(cleanEmail)
    }, VERIFY_MS)
  }

  const urgent = seconds <= 60 && seconds > 0

  return (
    <div className="pfc-page">
      <div className="pfc-card">
        <img src="/icon.png" alt="Showo" className="pfc-logo" />
        <p className="pfc-eyebrow">Acesso direto, fecha quando o tempo acabar</p>
        <h1 className="pfc-title">Os 7 erros que fecham o teu portefólio</h1>
        <p className="pfc-subtitle">
          Checklist gratuita para quem está a montar um portefólio de projetos
          (PAP, estágio, universidade ou freelance) e quer saber se vai ser
          levado a sério por quem o avalia.
        </p>

        <ul className="pfc-list">
          {MISTAKES.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>

        {status === 'sent' ? (
          <div className="pfc-success">
            <p className="pfc-success-main">Checklist enviada. Vai ao teu email (e às spam, por garantia).</p>
            <a
              href="/register?utm_source=lead_magnet&utm_campaign=portfolio_checklist"
              className="pfc-cta-now"
            >
              Já podes começar a corrigir o teu projeto agora
            </a>
          </div>
        ) : status === 'verifying' || status === 'sending' ? (
          <div className="pfc-verifying">
            <span className="pfc-spinner" aria-hidden="true" />
            Estás na fila. A verificar o teu acesso...
          </div>
        ) : status === 'rechecking' ? (
          <div className="pfc-verifying">
            <span className="pfc-spinner" aria-hidden="true" />
            Estás na fila. A verificar se já há acesso disponível...
          </div>
        ) : status === 'expired' ? (
          <div className="pfc-expired">
            <p>O tempo acabou. Este acesso direto fechou.</p>
            <button type="button" className="pfc-recheck" onClick={recheckAccess}>
              Verificar se já reabriu
            </button>
          </div>
        ) : (
          <form className="pfc-form" onSubmit={handleSubmit}>
            <p className={`pfc-timer ${urgent ? 'pfc-timer-urgent' : ''}`}>
              Acesso disponível por {formatTime(seconds)}
            </p>
            <input
              type="email"
              required
              placeholder="o-teu-email@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pfc-input"
            />
            <button type="submit" className="pfc-submit">
              Quero a checklist antes que fecha
            </button>
            {status === 'error' && (
              <p className="pfc-error">Não foi possível enviar. Tenta outra vez.</p>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
