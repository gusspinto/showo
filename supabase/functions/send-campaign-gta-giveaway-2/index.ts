import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

/* ══════════════════════════════════════════════════════════════════════════
   CAMPANHA "GTA VI", 2º EMAIL (07/12, reescrito a 18/12). Envio único, não
   é cron. Público (alargado a 18/12, pedido do Gustavo): TODOS os
   utilizadores atuais com email real, excluindo contas internas e quem
   fez opt-out de campanhas, já não só quem recebeu o 1º email de 24/11.
   O filtro antigo (`receivedFirst`) deixava de fora qualquer conta criada
   depois de 24/11, 811 pessoas nunca tocadas por esta campanha, confirmado
   por query direta antes de alargar.

   Decisão (Gustavo, 07/12): nada de "pagar para ter mais hipóteses". Em
   Portugal isso é jogo de fortuna e azar pago (DL 422/89), precisa de
   licença da SRIJ. A entrada é 1 por utilizador, grátis.

   Mudança de mecânica (Gustavo, 18/12): mesmo sem pagamento, um sorteio
   por sorte (à sorte, ao acaso) continua a precisar de autorização da
   câmara municipal como "modalidade afim de jogo de fortuna ou azar"
   (vários regulamentos municipais tratam "sorteios" e "concursos
   publicitários" assim, mesmo de entrada grátis). Pedido ao advogado
   ainda sem resposta completa sobre esse ponto específico. Em vez de
   esperar, o vencedor passa a ser escolhido POR MÉRITO, não à sorte: o
   projeto mais completo e com a melhor narrativa no diário, escolhido
   pelo Gustavo, com o critério já publicado aqui no próprio email e no
   cartão do dashboard antes da escolha. Isto tira a campanha do regime
   de jogo (exclusão para operações que dependem exclusivamente de
   perícia/mérito, não de sorte). Já não é um "sorteio", é uma escolha.

   O que mudou antes disto (dados reais do 1º email): das 1105 pessoas que
   o receberam, 492 (45%) já têm projeto publicado e nunca clicaram em
   "Participar". Essa é a alavanca, não a mecânica da escolha. Por isso
   este email tem 3 variantes conforme o estado real da pessoa:
     - já confirmou entrada -> reforça que está a concorrer, empurra o
       bónus garantido da assinatura (separado da escolha do vencedor)
     - tem projeto publicado, não confirmou -> "falta-te só 1 clique"
     - não tem projeto publicado -> pitch original, com data da escolha

   Prazo para confirmar participação / escolha do vencedor: 29/12/2026,
   confirmado pelo Gustavo a 18/12 (dá tempo real a quem só agora vai
   receber este email).

   Mesmo padrão de segurança das outras campanhas em massa (lock, limite
   por corrida, paginação explícita para dedup, ordem estável, magic
   link no CTA), ver docs/licoes-aprendidas.md.

   Modo de teste: { test_user_id } no corpo.
   ══════════════════════════════════════════════════════════════════════════ */

const FROM = 'Showo <hello@showo.pt>'
const APP = 'https://showo.pt'
const EMAIL_TYPE = 'campaign_gta_giveaway_2'
const INTERNAL_EMAILS = new Set(['guspintobusiness@gmail.com', 'brunosilva.smd@gmail.com'])
const DRAW_DATE_LABEL = '29 de dezembro'
const CRITERIA_TEXT = 'projeto mais completo e com a melhor narrativa no diário'

function esc(v: unknown) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

async function signUserId(userId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId))
  return Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function buildDashboardLink(supabase: ReturnType<typeof createClient>, email: string): Promise<string> {
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { redirectTo: `${APP}/dashboard` },
  })
  if (error || !data?.properties?.action_link) {
    console.error(`[gta-campaign-2] generateLink falhou para ${email}: ${error?.message ?? 'sem action_link'}`)
    return `${APP}/dashboard`
  }
  return data.properties.action_link
}

type Segment = 'entered' | 'published_not_entered' | 'no_project'

function buildHtml(opts: { segment: Segment; unsubscribeUrl: string; entryCount: number; dashboardLink: string }) {
  const { segment, unsubscribeUrl, entryCount, dashboardLink } = opts

  let headline: string
  let body: string
  let ctaLabel: string

  if (segment === 'entered') {
    headline = `Estás a concorrer a um GTA VI. Escolha a ${DRAW_DATE_LABEL}.`
    body = `
      <tr><td style="padding:0 0 24px;color:#888888;font-size:16px;line-height:1.5;">Já confirmaste a tua participação, não precisas de fazer mais nada. Escolho o vencedor a ${DRAW_DATE_LABEL}, entre quem confirmou, pelo ${CRITERIA_TEXT}. Neste momento há ${entryCount} ${entryCount === 1 ? 'pessoa' : 'pessoas'} a concorrer.</td></tr>
      <tr><td style="padding:0 0 10px;color:#666666;font-size:11px;font-weight:700;letter-spacing:0.08em;">BÓNUS DE ASSINATURA, GARANTIDO</td></tr>
      <tr><td style="padding:0 0 28px;color:#f0f0f0;font-size:16px;line-height:1.6;font-weight:700;">Assina o Plus ou o anual esta semana e levas já 1 mês extra, independente de quem ganhar o GTA VI.</td></tr>`
    ctaLabel = 'Ver o meu painel'
  } else if (segment === 'published_not_entered') {
    headline = 'Falta-te só 1 clique para concorreres a um GTA VI'
    body = `
      <tr><td style="padding:0 0 24px;color:#888888;font-size:16px;line-height:1.5;">Já tens um projeto publicado no Showo, por isso já cumpriste a parte difícil. Só falta abrir o teu painel e clicar em "Participar".</td></tr>
      <tr><td style="padding:0 0 28px;color:#f0f0f0;font-size:16px;line-height:1.6;font-weight:700;">Escolho o vencedor a ${DRAW_DATE_LABEL}, pelo ${CRITERIA_TEXT}. Neste momento há ${entryCount} ${entryCount === 1 ? 'pessoa' : 'pessoas'} a concorrer.</td></tr>`
    ctaLabel = 'Participar agora'
  } else {
    headline = `Concorre a um GTA VI até ${DRAW_DATE_LABEL}`
    body = `
      <tr><td style="padding:0 0 24px;color:#888888;font-size:16px;line-height:1.5;">Publicar o teu primeiro projeto no Showo e confirmar no painel entra-te a concorrer. Escolho o vencedor pelo ${CRITERIA_TEXT}, não à sorte. Neste momento há ${entryCount} ${entryCount === 1 ? 'pessoa' : 'pessoas'} a concorrer.</td></tr>
      <tr><td style="padding:0 0 10px;color:#666666;font-size:11px;font-weight:700;letter-spacing:0.08em;">PASSOS A SEGUIR</td></tr>
      <tr><td style="padding:0 0 10px;color:#f0f0f0;font-size:16px;line-height:1.6;">&#8226;&nbsp; Publica o teu primeiro projeto</td></tr>
      <tr><td style="padding:0 0 10px;color:#f0f0f0;font-size:16px;line-height:1.6;">&#8226;&nbsp; Abre o teu painel e clica em "Participar"</td></tr>
      <tr><td style="padding:0 0 28px;color:#f0f0f0;font-size:16px;line-height:1.6;">&#8226;&nbsp; Pronto, estás a concorrer</td></tr>
      <tr><td style="padding:0 0 10px;color:#666666;font-size:11px;font-weight:700;letter-spacing:0.08em;">BÓNUS DE ASSINATURA, GARANTIDO</td></tr>
      <tr><td style="padding:0 0 28px;color:#f0f0f0;font-size:16px;line-height:1.6;font-weight:700;">Assina o Plus ou o anual esta semana e levas já 1 mês extra.</td></tr>`
    ctaLabel = 'Ir ao meu painel'
  }

  return `
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#080808" style="background:#080808;">
  <tr>
    <td align="center" bgcolor="#080808" style="background:#080808;padding:48px 24px;font-family:-apple-system,Helvetica,Arial,sans-serif;">
      <table role="presentation" width="440" border="0" cellpadding="0" cellspacing="0" style="max-width:440px;width:100%;text-align:left;">
        <tr><td style="padding:0 0 28px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="padding:0 8px 0 0;"><img src="${APP}/icon.png" alt="" width="28" height="28" style="display:block;border:0;" /></td>
            <td style="color:#f0f0f0;font-size:16px;font-weight:700;letter-spacing:-0.01em;">Showo</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:0 0 24px;color:#f0f0f0;font-size:28px;line-height:1.25;font-weight:800;letter-spacing:-0.01em;">${esc(headline)}</td></tr>
        ${body}
        <tr><td style="padding:0 0 32px;color:#888888;font-size:16px;line-height:1.5;">O prémio é só o empurrão. O que levas a sério é um portefólio pronto a mostrar a quem decidir se confia em ti.</td></tr>
        <tr><td style="padding:0 0 40px;"><a href="${esc(dashboardLink)}" style="display:inline-block;background:#2B7EF5;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">${esc(ctaLabel)}</a></td></tr>
        <tr><td style="font-size:11px;color:#555555;">Showo &middot; <a href="${APP}" style="color:#555555;">showo.pt</a> &middot; <a href="${esc(unsubscribeUrl)}" style="color:#555555;">cancelar emails de campanhas</a></td></tr>
      </table>
    </td>
  </tr>
</table>`
}

function subjectFor(segment: Segment) {
  if (segment === 'entered') return `A escolha do vencedor do GTA VI é a ${DRAW_DATE_LABEL}`
  if (segment === 'published_not_entered') return 'Falta-te 1 clique para concorreres a um GTA VI'
  return `Concorre a um GTA VI até ${DRAW_DATE_LABEL}`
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
    } catch { /* corpo vazio é normal */ }

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

    async function sendWithRetry(payload: unknown, label: string): Promise<Response> {
      let res: Response | null = null
      for (let attempt = 1; attempt <= 3; attempt++) {
        res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (res.ok || (res.status !== 429 && res.status < 500)) break
        const wait = Number(res.headers.get('retry-after')) * 1000 || attempt * 1500
        console.error(`[gta-campaign-2] ${label}: HTTP ${res.status} (tentativa ${attempt}/3), a esperar ${wait}ms`)
        await sleep(wait)
      }
      if (res && !res.ok) console.error(`[gta-campaign-2] ${label}: falhou com HTTP ${res.status}`)
      return res!
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { count: entryCountRaw } = await supabase
      .from('gta_giveaway_entries')
      .select('id', { count: 'exact', head: true })
    const entryCount = entryCountRaw ?? 0

    async function segmentFor(userId: string): Promise<Segment> {
      const { data: entry } = await supabase
        .from('gta_giveaway_entries')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle()
      if (entry) return 'entered'

      const { data: pub } = await supabase
        .from('projects')
        .select('id')
        .eq('user_id', userId)
        .eq('visibility', 'public')
        .limit(1)
        .maybeSingle()
      return pub ? 'published_not_entered' : 'no_project'
    }

    let sent = 0
    let skipped = 0
    const errors: string[] = []

    if (testUserId) {
      const { data: userData, error: userErr } = await supabase.auth.admin.getUserById(testUserId)
      if (userErr || !userData?.user?.email) throw new Error('test_user_id inválido')

      const segment = await segmentFor(testUserId)
      const unsubSig = await signUserId(testUserId, cronSecret)
      const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/campaign-unsubscribe?u=${testUserId}&sig=${unsubSig}`
      const dashboardLink = await buildDashboardLink(supabase, userData.user.email)
      const html = buildHtml({ segment, unsubscribeUrl, entryCount, dashboardLink })

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM,
          to: userData.user.email,
          subject: subjectFor(segment),
          html,
          headers: {
            'List-Unsubscribe': `<${unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }),
      })
      if (!res.ok) errors.push(await res.text())
      else sent++

      return new Response(JSON.stringify({ ok: errors.length === 0, mode: 'test', segment, sent, entryCount, errors }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Envio real: lock contra corridas sobrepostas (mesmo padrão das
    // outras campanhas, ver docs/licoes-aprendidas.md).
    const { data: lockAcquired } = await supabase.rpc('try_acquire_function_lock', {
      p_name: 'send-campaign-gta-giveaway-2',
      p_stale_minutes: 8,
    })
    if (!lockAcquired) {
      return new Response(JSON.stringify({ ok: true, skipped_reason: 'already_running' }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    try {
      const MAX_SENT_PER_RUN = 100

      // Mesma dedup com paginação explícita das outras campanhas (o Max
      // Rows do projeto ignora .limit() maior, ver lição de 27/11).
      async function loadUserIdSet(emailType: string): Promise<Set<string>> {
        const set = new Set<string>()
        for (let p = 0; ; p++) {
          const { data: chunk } = await supabase
            .from('email_sends')
            .select('user_id')
            .eq('email_type', emailType)
            .range(p * 1000, p * 1000 + 999)
          for (const r of chunk ?? []) set.add(r.user_id)
          if (!chunk || chunk.length < 1000) break
        }
        return set
      }

      console.log('[gta-campaign-2] a carregar dedup...')
      const alreadySentSecond = await loadUserIdSet(EMAIL_TYPE)
      console.log(`[gta-campaign-2] dedup carregado: alreadySentSecond=${alreadySentSecond.size}`)

      let page = 1
      const perPage = 200
      outer: for (;;) {
        console.log(`[gta-campaign-2] a listar página ${page}...`)
        const { data: pageData, error: listErr } = await supabase.auth.admin.listUsers({ page, perPage })
        if (listErr) throw listErr
        console.log(`[gta-campaign-2] página ${page} carregada: ${pageData?.users?.length ?? 0} users`)
        if (!pageData?.users?.length) break

        const ids = pageData.users.map(u => u.id)
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, is_admin, marketing_campaign_opted_out, created_at')
          .in('id', ids)
        const profileMap = new Map((profiles ?? []).map(p => [p.id, p]))

        const sortedUsers = [...pageData.users].sort((a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

        for (const u of sortedUsers) {
          try {
            if (sent >= MAX_SENT_PER_RUN) break outer
            if (!u.email) continue
            if (INTERNAL_EMAILS.has(u.email)) { skipped++; continue }
            if (alreadySentSecond.has(u.id)) { skipped++; continue }
            const profile = profileMap.get(u.id)
            if (profile?.is_admin) { skipped++; continue }
            if (profile?.marketing_campaign_opted_out) { skipped++; continue }

            console.log(`[gta-campaign-2] a processar ${u.email}...`)
            const segment = await segmentFor(u.id)
            const unsubSig = await signUserId(u.id, cronSecret)
            const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/campaign-unsubscribe?u=${u.id}&sig=${unsubSig}`
            const dashboardLink = await buildDashboardLink(supabase, u.email)
            const html = buildHtml({ segment, unsubscribeUrl, entryCount, dashboardLink })
            console.log(`[gta-campaign-2] link pronto para ${u.email}, a enviar via Resend...`)

            const res = await sendWithRetry({
              from: FROM,
              to: u.email,
              subject: subjectFor(segment),
              html,
              headers: {
                'List-Unsubscribe': `<${unsubscribeUrl}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
              },
            }, u.email)
            await sleep(600)
            if (!res.ok) { errors.push(`${u.email}: ${await res.text()}`); continue }

            const { id: resendId } = await res.json()
            if (resendId) {
              await supabase.from('email_sends').insert({
                user_id: u.id,
                email_type: EMAIL_TYPE,
                resend_id: resendId,
                to_email: u.email,
              })
            }
            sent++
            await supabase.rpc('touch_function_lock', { p_name: 'send-campaign-gta-giveaway-2' })
          } catch (e) {
            errors.push(`${u.email ?? u.id}: ${String(e)}`)
          }
        }

        if (pageData.users.length < perPage) break
        page++
      }

      return new Response(JSON.stringify({ ok: errors.length === 0, mode: 'real', sent, skipped, entryCount, errors }), {
        headers: { 'Content-Type': 'application/json' },
      })
    } finally {
      await supabase.rpc('release_function_lock', { p_name: 'send-campaign-gta-giveaway-2' })
    }
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Erro interno.', detail: String(e) }), { status: 500 })
  }
})
