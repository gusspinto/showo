import { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { trackEvent } from '../lib/analytics'
import './AuditoriaPortfolioResultado.css'

export default function AuditoriaPortfolioResultado() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading: authLoading, signOut } = useAuth()
  const auditId = new URLSearchParams(location.search).get('id')

  // loading | not_ready | audit_not_found | already_claimed | email_mismatch | error | ready
  const [state, setState] = useState('loading')
  const [result, setResult] = useState(null)
  const fetchedRef = useRef(false)
  const resultTracked = useRef(false)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/login?next=' + encodeURIComponent(location.pathname + location.search))
      return
    }
    if (!auditId) {
      setState('error')
      return
    }
    if (fetchedRef.current) return
    fetchedRef.current = true
    fetchResult()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, auditId])

  async function fetchResult() {
    setState('loading')
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('get-portfolio-audit', {
        body: { auditId },
      })
      if (fnErr) {
        let body = null
        try { body = await fnErr.context?.json?.() } catch { /* ignore */ }
        const code = body?.error || data?.error || 'internal'
        setState(stateForError(code))
        return
      }
      if (data?.error) {
        setState(stateForError(data.error))
        return
      }
      if (!data?.result) {
        setState('error')
        return
      }
      setResult(data.result)
      setState('ready')
    } catch {
      setState('error')
    }
  }

  function stateForError(code) {
    if (code === 'not_ready') return 'not_ready'
    if (code === 'audit_not_found') return 'audit_not_found'
    if (code === 'invalid_audit_id') return 'audit_not_found'
    if (code === 'already_claimed') return 'already_claimed'
    if (code === 'email_mismatch') return 'email_mismatch'
    return 'error'
  }

  useEffect(() => {
    if (state === 'ready' && !resultTracked.current) {
      trackEvent('auditoria_portfolio_resultado_visto')
      resultTracked.current = true
    }
  }, [state])

  if (authLoading || !user) {
    return (
      <div className="apr-page">
        <div className="apr-card">
          <div className="apr-state">
            <span className="apr-spinner" aria-hidden="true" />
            <p>A verificar a tua sessão...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="apr-page">
      <div className="apr-card">
        {state === 'loading' && (
          <div className="apr-state">
            <span className="apr-spinner" aria-hidden="true" />
            <p>A carregar a tua análise...</p>
          </div>
        )}

        {state === 'not_ready' && (
          <div className="apr-state">
            <p>A tua análise ainda está a ser processada. Tenta recarregar a página em alguns segundos.</p>
            <button type="button" className="apr-reload" onClick={fetchResult}>
              Recarregar
            </button>
          </div>
        )}

        {state === 'audit_not_found' && (
          <div className="apr-state">
            <p>Não encontrámos esta análise.</p>
          </div>
        )}

        {state === 'already_claimed' && (
          <div className="apr-state">
            <p>Esta análise já está associada a outra conta.</p>
          </div>
        )}

        {state === 'email_mismatch' && (
          <div className="apr-state">
            <p>Esta análise foi feita com outro email. Inicia sessão com o email que usaste no formulário para a veres.</p>
            <button
              type="button"
              className="apr-link-alt"
              onClick={async () => {
                // A sessão atual (com o email errado) tem de terminar antes de
                // navegar para o login, senão o Login.jsx vê sessão ativa e
                // redireciona logo de volta para aqui, repetindo o mesmo erro
                // sem nunca mostrar o formulário para trocar de conta.
                await signOut()
                window.location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search)
              }}
            >
              Iniciar sessão com outro email
            </button>
          </div>
        )}

        {state === 'error' && (
          <div className="apr-state">
            <p>Não foi possível carregar a tua análise. Tenta recarregar a página.</p>
            <button type="button" className="apr-reload" onClick={fetchResult}>
              Recarregar
            </button>
          </div>
        )}

        {state === 'ready' && result && (
          <>
            <div className="apr-seal">
              <span className="apr-seal-score">{result.score}</span>
              <span className="apr-seal-label">pontos</span>
            </div>
            {result.percentile_label && (
              <p className="apr-percentile">{result.percentile_label}</p>
            )}

            <div className="apr-block">
              <p className="apr-block-title">A frase mais fraca do que escreveste</p>
              <p className="apr-quote">&ldquo;{result.weakest_sentence}&rdquo;</p>
              <p className="apr-quote-note">Esta frase é tua, copiada diretamente do que colaste.</p>
            </div>

            <div className="apr-block">
              <p className="apr-block-title">Porque perdes a atenção em 8 segundos</p>
              <p className="apr-block-text">{result.eight_second_fail}</p>
            </div>

            <div className="apr-closing">
              <p>
                Isto é só o diagnóstico. A correção a sério acontece a construir o teu
                portefólio de verdade no Showo, com as secções certas e exemplos reais do que fizeste.
              </p>
              <a href="/novo" className="apr-cta">
                Criar o meu portefólio agora
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
