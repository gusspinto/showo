import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import './PortfolioChecklist.css'

const TIMER_SECONDS = 15 * 60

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
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [seconds, setSeconds] = useState(TIMER_SECONDS)
  const intervalRef = useRef(null)

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setSeconds((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(intervalRef.current)
  }, [])

  function resetTimer() {
    setSeconds(TIMER_SECONDS)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (status === 'sending' || seconds === 0) return
    setStatus('sending')
    try {
      const { error } = await supabase.functions.invoke('send-lead-magnet', {
        body: { email: email.trim() },
      })
      if (error) throw error
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="pfc-page">
      <div className="pfc-card">
        <img src="/icon.png" alt="Showo" className="pfc-logo" />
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
            Checklist enviada. Vai ao teu email (e às spam, por garantia).
          </div>
        ) : seconds === 0 ? (
          <div className="pfc-expired">
            <p>O acesso direto fechou.</p>
            <button type="button" className="pfc-recheck" onClick={resetTimer}>
              Verificar elegibilidade outra vez
            </button>
          </div>
        ) : (
          <form className="pfc-form" onSubmit={handleSubmit}>
            <p className="pfc-timer">Acesso disponível por {formatTime(seconds)}</p>
            <input
              type="email"
              required
              placeholder="o-teu-email@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pfc-input"
              disabled={status === 'sending'}
            />
            <button type="submit" className="pfc-submit" disabled={status === 'sending'}>
              {status === 'sending' ? 'A enviar...' : 'Quero a checklist'}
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
