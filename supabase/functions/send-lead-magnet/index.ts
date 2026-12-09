import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getCorsHeaders, checkRateLimit } from '../_shared/rateLimit.ts'

const FROM = 'Showo <hello@showo.pt>'
const SUBJECT = 'Os 7 erros que fecham o teu portefólio'

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function buildHtml(): string {
  const items = [
    ['Começas pelo "Sobre mim"', 'Quem avalia quer ver o projeto primeiro. Se a primeira coisa que aparece é um parágrafo sobre ti, perdeste os primeiros 10 segundos, que são os que decidem se continuam a ler.'],
    ['Não há nenhum número', 'Projeto "feito com sucesso" não diz nada. "Reduziu o tempo de X em Y%" diz tudo. Se não tens métrica, usa uma aproximação honesta, mas usa uma.'],
    ['Lista tecnologias sem dizer porquê', 'React, Node, Figma. Ok, mas porque escolheste essas e não outras? Essa decisão é o que mostra que pensaste, não só que seguiste um tutorial.'],
    ['Zero imagens do produto a funcionar', 'Texto sozinho não prova nada. Um print do ecrã real, ou melhor, um vídeo curto a usar, vale mais do que três parágrafos a descrever.'],
    ['Não há nenhum desafio mencionado', 'Um projeto sem obstáculo nenhum parece inventado. O que correu mal, e o que fizeste quando correu mal, é a parte que mostra capacidade real.'],
    ['Não se sabe o que fizeste tu', 'Se foi em grupo e o texto só diz "nós fizemos", quem lê não sabe qual foi o teu contributo específico. Sê explícito sobre a tua parte.'],
    ['Não dá para experimentar nada', 'Link morto, sem demo, sem protótipo clicável. Se a pessoa não consegue tocar no resultado, fica só com a tua palavra, e isso não chega.'],
  ]
  const rows = items.map((it, i) => `
    <tr>
      <td style="padding:0 0 20px;vertical-align:top;">
        <table border="0" cellspacing="0" cellpadding="0"><tr>
          <td style="width:28px;height:28px;border-radius:50%;background:#1C2333;color:#fff;font-family:Arial,sans-serif;font-size:13px;font-weight:700;text-align:center;vertical-align:middle;">${i + 1}</td>
          <td style="padding-left:12px;">
            <p style="margin:0 0 4px;font-family:Arial,sans-serif;font-size:15px;font-weight:700;color:#1a1a1a;">${it[0]}</p>
            <p style="margin:0;font-family:Arial,sans-serif;font-size:13px;color:#666;line-height:1.5;">${it[1]}</p>
          </td>
        </tr></table>
      </td>
    </tr>`).join('')

  return `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:40px 20px;">
    <img src="https://showo.pt/icon.png" alt="Showo" width="100" style="display:block;margin:0 auto 28px;" />
    <h2 style="text-align:center;font-size:19px;font-weight:700;color:#1a1a1a;margin:0 0 8px;">Os 7 erros que fecham o teu portefólio</h2>
    <p style="text-align:center;font-size:13px;color:#666;line-height:1.6;margin:0 0 32px;">Cada um destes é suficiente, sozinho, para quem avalia deixar de ler. Verifica o teu projeto contra esta lista.</p>
    <table border="0" cellspacing="0" cellpadding="0" width="100%">${rows}</table>
    <table border="0" cellspacing="0" cellpadding="0" align="center" style="margin:16px auto 28px;">
      <tr>
        <td align="center" style="background:#3B82F6;border-radius:8px;">
          <a href="https://showo.pt/register?utm_source=lead_magnet&utm_campaign=portfolio_checklist" target="_blank" style="display:inline-block;padding:12px 36px;font-family:Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Corrigir o meu projeto no Showo</a>
        </td>
      </tr>
    </table>
    <p style="text-align:center;font-size:11px;color:#aaa;margin:0;">Respondes a este email se tiveres dúvidas sobre algum ponto.</p>
  </div>`
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const allowed = await checkRateLimit(req, 'send-lead-magnet', 5)
  if (!allowed) {
    return new Response(JSON.stringify({ error: 'Demasiados pedidos. Tenta mais tarde.' }), {
      status: 429, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  try {
    const { email } = await req.json()
    if (typeof email !== 'string' || !isValidEmail(email.trim())) {
      return new Response(JSON.stringify({ error: 'Email inválido.' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }
    const cleanEmail = email.trim().toLowerCase()

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) throw new Error('RESEND_API_KEY not configured')

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )
    await supabase.from('lead_magnet_signups').insert({ email: cleanEmail, magnet: 'portfolio_checklist' })

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: cleanEmail, subject: SUBJECT, html: buildHtml() }),
    })

    if (!res.ok) {
      const err = await res.text()
      console.error('[send-lead-magnet] Resend error:', err)
      return new Response(JSON.stringify({ error: 'email_failed' }), {
        status: 502, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('[send-lead-magnet]', e)
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500, headers: cors,
    })
  }
})
