import { useEffect, useState } from 'react'
import { CloseIcon as X } from '@solar-icons/react/bold/close'
import { supabase } from '../../lib/supabase'
import { resolvePlanId, getPlan } from '../../lib/plans'
import { useAuth } from '../../context/AuthContext'
import { Card, CardTitle, Button } from '../ui'

/* Cartão de participação na campanha do GTA VI, no dashboard, não um
   pop-up nem uma página à parte, com a tipografia e os componentes
   normais da plataforma (Card/CardTitle/Button), sem ícone decorativo
   grande. Pedido do Gustavo: antes disto o email dizia "já participas" só
   por ter projeto publicado, sem clique nenhum, não dava a sensação real
   de participação, e não repetia o briefing do email (o que se ganha com
   cada ação). Agora há um clique explícito que grava em
   public.gta_giveaway_entries, com o plano atual da pessoa
   (resolvePlanId) à data da confirmação.

   Enquadramento legal, reescrito a 18/12 (ver docs/licoes-aprendidas.md
   para o histórico completo): a entrada nunca foi por pagamento (DL
   422/89), mas um sorteio decidido à sorte, mesmo grátis, ainda conta
   como "modalidade afim de jogo de fortuna ou azar" e precisaria de
   autorização da câmara municipal, que não temos. Por isso o vencedor
   passa a ser ESCOLHIDO POR MÉRITO pelo Gustavo (projeto mais completo e
   melhor narrativa no diário), nunca à sorte, critério publicado aqui e
   no email. Isto tira a campanha do regime de jogo. O benefício de
   assinar continua sempre garantido e à parte da escolha do vencedor.

   Dispensar: antes disto, um clique no "X" escondia o cartão para
   sempre (localStorage), mesmo para quem ainda não tinha participado,
   perdendo gente que só queria tirar o cartão da frente um bocado.
   Agora só fica escondido para sempre quando já está confirmado (não há
   mais nada a fazer); nos outros estados, dispensar é só para a sessão
   atual (sessionStorage), volta a aparecer na próxima visita. Contas de
   escola não veem o benefício de assinar, o plano delas é atribuído pela
   escola, não comprado por elas. */

const DRAW_DATE_LABEL = '29 de dezembro'
const CRITERIA_TEXT = 'projeto mais completo e com a melhor narrativa no diário'
const BRIEFING_BASE = [
  'Publicas o teu primeiro projeto: entras automaticamente a concorrer a um GTA VI, de graça.',
  `A escolha tem o GTA VI para 1 pessoa, e 2 meses de Plus grátis para mais 2 pessoas, todos só por participarem.`,
]
const BRIEFING_SUBSCRIBE = 'Se assinares o Plus ou o anual esta semana, ganhas já 1 mês extra garantido, sem depender da escolha do vencedor.'
const CRITERIA_ANNOUNCEMENT = `O Gustavo escolhe o vencedor a ${DRAW_DATE_LABEL}, entre quem confirmar participação, pelo ${CRITERIA_TEXT}.`
const WINNER_ANNOUNCEMENT = 'O vencedor é anunciado no Instagram, @showohq, à vista de todos.'

export default function GtaGiveawayCard({ userId, profile, projectCount }) {
  const { isSchoolAccount } = useAuth()
  const [status, setStatus] = useState('loading') // loading | needs_project | can_confirm | confirming | confirmed | error
  const [dismissed, setDismissed] = useState(false)

  const sessionKey = `showo_gta_dismissed_session_${userId}`
  const confirmedKey = `showo_gta_dismissed_confirmed_${userId}`

  useEffect(() => {
    try {
      if (localStorage.getItem(confirmedKey) === '1') { setDismissed(true); return }
      if (sessionStorage.getItem(sessionKey) === '1') setDismissed(true)
    } catch { /* ignore */ }
  }, [sessionKey, confirmedKey])

  useEffect(() => {
    if (!userId || projectCount == null) return
    let cancelled = false
    supabase.from('gta_giveaway_entries').select('id').eq('user_id', userId).maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        if (data) setStatus('confirmed')
        else if (projectCount > 0) setStatus('can_confirm')
        else setStatus('needs_project')
      })
    return () => { cancelled = true }
  }, [userId, projectCount])

  async function handleConfirm() {
    setStatus('confirming')
    const { error } = await supabase.from('gta_giveaway_entries').insert({
      user_id: userId,
      plan_at_entry: resolvePlanId(profile),
    })
    if (error) { setStatus('error'); return }
    setStatus('confirmed')
  }

  function dismiss() {
    try {
      if (status === 'confirmed') localStorage.setItem(confirmedKey, '1')
      else sessionStorage.setItem(sessionKey, '1')
    } catch { /* ignore */ }
    setDismissed(true)
  }

  if (dismissed || status === 'loading') return null

  const planLabel = getPlan(resolvePlanId(profile))?.name
  const briefing = isSchoolAccount ? BRIEFING_BASE : [...BRIEFING_BASE, BRIEFING_SUBSCRIBE]

  return (
    <Card padding="md" style={{ position: 'relative', marginBottom: 'var(--sp-4)' }}>
      <button
        onClick={dismiss}
        aria-label="Dispensar"
        style={{ position: 'absolute', top: 10, right: 10, width: 26, height: 26, minHeight: 26, background: 'transparent', border: 'none', borderRadius: 7, cursor: 'pointer', color: 'var(--color-text-tertiary)', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      ><X size={13} /></button>

      <CardTitle style={{ marginBottom: 10, paddingRight: 24 }}>
        {status === 'confirmed' ? 'Estás a concorrer a um GTA VI' : 'Concorre a um GTA VI'}
      </CardTitle>

      {status !== 'confirmed' && (
        <>
          <ul style={{ margin: '0 0 8px', padding: '0 0 0 18px', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
            {briefing.map((line, i) => <li key={i} style={{ marginBottom: 4 }}>{line}</li>)}
          </ul>
          <p style={{ margin: '0 0 6px', fontSize: 'var(--text-xs)', color: 'var(--color-text-tertiary)' }}>{CRITERIA_ANNOUNCEMENT}</p>
          <p style={{ margin: '0 0 14px', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-primary)' }}>{WINNER_ANNOUNCEMENT}</p>
        </>
      )}

      {status === 'needs_project' && (
        <Button size="sm" onClick={() => { window.location.href = '/novo' }}>Publicar o meu projeto</Button>
      )}

      {status === 'can_confirm' && (
        <>
          <p style={{ margin: '0 0 12px', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
            Já tens projeto publicado, és elegível. Falta só confirmares{planLabel ? ` (plano ${planLabel})` : ''}.
          </p>
          <Button size="sm" onClick={handleConfirm}>Participar</Button>
        </>
      )}

      {status === 'confirming' && (
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>A confirmar…</p>
      )}

      {status === 'confirmed' && (
        <>
          <p style={{ margin: '0 0 6px', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
            Avisamos por email quem ganha.{!isSchoolAccount && ' Se ainda não assinaste o Plus ou o anual esta semana, continuas a tempo de garantir o mês extra.'}
          </p>
          <p style={{ margin: '0 0 6px', fontSize: 'var(--text-xs)', color: 'var(--color-text-tertiary)' }}>{CRITERIA_ANNOUNCEMENT}</p>
          <p style={{ margin: 0, fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-primary)' }}>{WINNER_ANNOUNCEMENT}</p>
        </>
      )}

      {status === 'error' && (
        <>
          <p style={{ margin: '0 0 10px', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>Não foi possível confirmar agora.</p>
          <Button size="sm" onClick={handleConfirm}>Tentar de novo</Button>
        </>
      )}
    </Card>
  )
}
