import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getCorsHeaders, getAuthUser } from '../_shared/rateLimit.ts'

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  try {
    const user = await getAuthUser(req)
    if (!user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const { auditId } = await req.json()
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (typeof auditId !== 'string' || !UUID_RE.test(auditId)) {
      return new Response(JSON.stringify({ error: 'invalid_audit_id' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const { data: audit, error: fetchError } = await supabase
      .from('portfolio_audits')
      .select('id, status, result, claimed_by, email')
      .eq('id', auditId)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!audit) {
      return new Response(JSON.stringify({ error: 'audit_not_found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    if (audit.status !== 'done') {
      return new Response(JSON.stringify({ error: 'not_ready' }), {
        status: 409, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    // Só a conta cujo email bate com o email da submissão original pode
    // reclamar ou ler esta auditoria, independentemente de já estar
    // reclamada ou não (ver task-4-fix2-report.md).
    if (!user.email || !audit.email || user.email.toLowerCase() !== audit.email.toLowerCase()) {
      return new Response(JSON.stringify({ error: 'email_mismatch' }), {
        status: 403, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    if (audit.claimed_by === user.id) {
      return new Response(JSON.stringify({ result: audit.result }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    if (audit.claimed_by !== null) {
      return new Response(JSON.stringify({ error: 'already_claimed' }), {
        status: 403, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    // Update atómico: só sucede se claimed_by continuar null neste exato
    // momento, para dois pedidos concorrentes (duas contas) nunca reclamarem
    // a mesma auditoria. Se afetar 0 linhas, outra conta já reclamou entretanto.
    const { data: claimed, error: claimError } = await supabase
      .from('portfolio_audits')
      .update({ claimed_by: user.id })
      .eq('id', auditId)
      .is('claimed_by', null)
      .select('claimed_by')

    if (claimError) throw claimError

    if (claimed && claimed.length > 0) {
      return new Response(JSON.stringify({ result: audit.result }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    // Perdemos a corrida: relê a linha para decidir se o dono somos nós
    // (reentrada que coincidiu com outra corrida) ou outra conta.
    const { data: recheck, error: recheckError } = await supabase
      .from('portfolio_audits')
      .select('claimed_by, result')
      .eq('id', auditId)
      .maybeSingle()

    if (recheckError) throw recheckError

    if (recheck?.claimed_by === user.id) {
      return new Response(JSON.stringify({ result: recheck.result }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ error: 'already_claimed' }), {
      status: 403, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('[get-portfolio-audit]', e)
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
})
