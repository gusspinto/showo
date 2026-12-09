import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

/* ══════════════════════════════════════════════════════════════════════════
   EMPURRÃO PARA PAGAR, SÓ PARA QUEM VEIO PELO LEAD MAGNET (checklist de
   portefólio, /portfolio-checklist). Peça que faltava no funil "lead
   magnet -> email -> landing page com escassez -> checkout": o que já
   existia (LP + 1º email, send-lead-magnet) termina em /register, uma
   conta grátis, sem nenhum empurrão depois disso para pagar.

   Público: profiles.signup_utm_source = 'lead_magnet', ainda no plano
   Grátis, conta criada há 3-10 dias (tempo para teres mexido no Showo,
   mas ainda fresco o suficiente para a checklist fazer sentido), nunca
   recebido este email, sem opt-out de campanhas.

   Importante: o link do 1º email (send-lead-magnet) só passou a levar
   ?utm_source=lead_magnet há pouco (07/12), antes disso só quem clicava
   no CTA da própria LP, após submeter o email, ficava com a atribuição.
   Por isso o público real desta campanha ainda deve ser pequeno durante
   algum tempo, até o funil ter tráfego a sério.

   Mesmo padrão de segurança das outras campanhas em massa (lock, limite
   por corrida, paginação explícita para dedup), ver docs/licoes-aprendidas.md.

   Modo de teste: { test_user_id } no corpo.
   ══════════════════════════════════════════════════════════════════════════ */

const FROM = 'Showo <hello@showo.pt>'
const APP = 'https://showo.pt'
const EMAIL_TYPE = 'lead_magnet_nudge'
const MIN_DAYS_SINCE_SIGNUP = 3
const MAX_DAYS_SINCE_SIGNUP = 10

function esc(v: unknown) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

function buildHtml(firstName: string | undefined) {
  return `
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#080808" style="background:#080808;">
  <tr>
    <td align="center" bgcolor="#080808" style="background:#080808;padding:48px 24px;font-family:-apple-system,Helvetica,Arial,sans-serif;">
      <table role="presentation" width="440" border="0" cellpadding="0" cellspacing="0" style="max-width:440px;width:100%;text-align:left;">
        <tr><td style="padding:0 0 28px;"><img src="${APP}/icon.png" alt="Showo" width="32" height="32" style="display:block;border:0;" /></td></tr>
        ${firstName ? `<tr><td style="padding:0 0 16px;color:#888888;font-size:16px;line-height:1.4;">${esc(firstName)},</td></tr>` : ''}
        <tr><td style="padding:0 0 24px;color:#f0f0f0;font-size:26px;line-height:1.3;font-weight:800;letter-spacing:-0.01em;">Leste os 7 erros.<br />O teu projeto continua igual.</td></tr>
        <tr><td style="padding:0 0 6px;color:#888888;font-size:16px;line-height:1.5;">Ler a lista não corrige nada.</td></tr>
        <tr><td style="padding:0 0 28px;color:#888888;font-size:16px;line-height:1.5;">Quem vai avaliar o teu projeto não sabe que a leste. Só vê o projeto como está agora.</td></tr>
        <tr><td style="padding:0 0 6px;color:#888888;font-size:16px;line-height:1.5;">No Plus, a IA aponta o erro exato que o teu projeto tem, com o que mudar.</td></tr>
        <tr><td style="padding:0 0 28px;color:#888888;font-size:16px;line-height:1.5;">2 minutos.</td></tr>
        <tr><td style="padding:0 0 24px;"><a href="${APP}/pricing?utm_source=lead_magnet&utm_campaign=portfolio_checklist_nudge" style="display:inline-block;background:#2B7EF5;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">Corrigir o meu projeto</a></td></tr>
        <tr><td style="font-size:11px;color:#555555;">Showo &middot; <a href="${APP}" style="color:#555555;">showo.pt</a></td></tr>
      </table>
    </td>
  </tr>
</table>`
}

Deno.serve(async (req) => {
  try {
    const cronSecret = Deno.env.get('CRON_SECRET')
    const provided = req.headers.get('x-cron-secret')
    if (!cronSecret || provided !== cronSecret) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
    }

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) throw new Error('RESEND_API_KEY not configured')

    let testUserId: string | null = null
    try {
      const body = await req.json()
      if (typeof body?.test_user_id === 'string') testUserId = body.test_user_id
    } catch { /* corpo vazio é normal na chamada do cron */ }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    let sent = 0
    let skipped = 0
    const errors: string[] = []

    async function sendTo(userId: string, email: string, fullName: string | null) {
      const html = buildHtml(fullName?.split(' ')[0])
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM,
          to: email,
          subject: 'Leste os 7 erros. O teu projeto continua igual.',
          html,
        }),
      })
      if (!res.ok) { errors.push(`${email}: ${await res.text()}`); return }
      const { id: resendId } = await res.json()
      if (resendId) {
        await supabase.from('email_sends').insert({
          user_id: userId,
          email_type: EMAIL_TYPE,
          resend_id: resendId,
          to_email: email,
        })
      }
      sent++
    }

    if (testUserId) {
      const { data: userData, error: userErr } = await supabase.auth.admin.getUserById(testUserId)
      if (userErr || !userData?.user?.email) throw new Error('test_user_id inválido')
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', testUserId).single()
      await sendTo(testUserId, userData.user.email, profile?.full_name ?? null)
      return new Response(JSON.stringify({ ok: errors.length === 0, mode: 'test', sent, errors }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Envio real: lock contra corridas sobrepostas, mesmo padrão das
    // outras campanhas (ver docs/licoes-aprendidas.md).
    const { data: lockAcquired } = await supabase.rpc('try_acquire_function_lock', {
      p_name: 'send-lead-magnet-nudge',
      p_stale_minutes: 8,
    })
    if (!lockAcquired) {
      return new Response(JSON.stringify({ ok: true, skipped_reason: 'already_running' }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    try {
      const MAX_SENT_PER_RUN = 40
      const now = new Date()
      const minCreatedAt = new Date(now.getTime() - MAX_DAYS_SINCE_SIGNUP * 86400000).toISOString()
      const maxCreatedAt = new Date(now.getTime() - MIN_DAYS_SINCE_SIGNUP * 86400000).toISOString()

      // Dedup com paginação explícita (o Max Rows do projeto ignora
      // .limit() maior, ver lição de 27/11), embora esta lista deva ser
      // pequena por agora.
      const alreadySent = new Set<string>()
      for (let p = 0; ; p++) {
        const { data: chunk } = await supabase
          .from('email_sends')
          .select('user_id')
          .eq('email_type', EMAIL_TYPE)
          .range(p * 1000, p * 1000 + 999)
        for (const r of chunk ?? []) alreadySent.add(r.user_id)
        if (!chunk || chunk.length < 1000) break
      }

      const { data: candidates, error: candErr } = await supabase
        .from('profiles')
        .select('id, full_name, created_at')
        .eq('signup_utm_source', 'lead_magnet')
        .or('plan.is.null,plan.eq.free')
        .eq('marketing_campaign_opted_out', false)
        .eq('is_admin', false)
        .gte('created_at', minCreatedAt)
        .lte('created_at', maxCreatedAt)
        .order('created_at', { ascending: true })
        .limit(1000)
      if (candErr) throw candErr

      for (const profile of candidates ?? []) {
        if (sent >= MAX_SENT_PER_RUN) break
        if (alreadySent.has(profile.id)) { skipped++; continue }

        const { data: userData } = await supabase.auth.admin.getUserById(profile.id)
        if (!userData?.user?.email) { skipped++; continue }

        try {
          await sendTo(profile.id, userData.user.email, profile.full_name)
          await supabase.rpc('touch_function_lock', { p_name: 'send-lead-magnet-nudge' })
        } catch (e) {
          errors.push(`${userData.user.email}: ${String(e)}`)
        }
      }

      return new Response(JSON.stringify({ ok: errors.length === 0, mode: 'real', candidates: candidates?.length ?? 0, sent, skipped, errors }), {
        headers: { 'Content-Type': 'application/json' },
      })
    } finally {
      await supabase.rpc('release_function_lock', { p_name: 'send-lead-magnet-nudge' })
    }
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Erro interno.', detail: String(e) }), { status: 500 })
  }
})
