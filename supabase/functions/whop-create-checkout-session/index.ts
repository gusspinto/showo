import { getAuthUser, getCorsHeaders, checkRateLimit } from '../_shared/rateLimit.ts'

/* ══════════════════════════════════════════════════════════════════════════
   CRIA UMA SESSÃO DE CHECKOUT NO WHOP, substitui create-checkout /
   create-annual-checkout (Stripe). O frontend redireciona para o
   purchase_url desta sessão (não usa o embed do Whop, abandonado depois de
   várias tentativas sem sucesso em produção: a sessão criada por este
   endpoint mostrava sempre "this checkout is no longer available" dentro
   do componente de embed, sem conseguirmos confirmar porquê sem acesso à
   documentação completa do Whop).

   Cria a sessão aqui em vez de usar o purchase_url do Plano diretamente
   para podermos anexar metadata.user_id, que o whop-webhook
   (payment.succeeded) lê de volta para saber a quem atualizar
   profiles.plan.

   ATUALIZAÇÃO 2026-11-30: a API v2 do Whop (POST /api/v2/checkout_sessions,
   usada aqui desde sempre) foi retirada pelo Whop a 13/11/2026. Desde
   então TODAS as tentativas de checkout (31 confirmadas em funnel_events)
   falhavam com 410 "Whop API v2 was retired", mostrado ao utilizador só
   como "Erro ao iniciar pagamento. Tenta novamente.", sem indicar a causa
   real. Ninguém reportou isto porque o erro nunca aparecia nos runtime
   errors do Vercel (é a edge function do Supabase que falha, não o
   frontend) nem em lado nenhum visível sem ir aos logs da função. Migrado
   para a v1 (POST /api/v1/checkout_configurations, variant_id em vez de
   plan_id), conforme o guia oficial de migração do Whop.
   ══════════════════════════════════════════════════════════════════════════ */

const PLAN_TO_WHOP_PLAN_ID: Record<string, Record<'monthly' | 'annual', string>> = {
  plus: {
    monthly: 'plan_NKq7gp0RahWnx',
    annual: 'plan_olyzpCXMgYlXI',
  },
  pro: {
    monthly: 'plan_uZg18icmbnVBp',
    annual: 'plan_fF025x79dcW50',
  },
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const user = await getAuthUser(req)
  if (!user) {
    return new Response(JSON.stringify({ error: 'Autenticação necessária.' }), {
      status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  const allowed = await checkRateLimit(req, 'whop-create-checkout-session', 10)
  if (!allowed) {
    return new Response(JSON.stringify({ error: 'Demasiados pedidos. Tenta mais tarde.' }), {
      status: 429, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  try {
    const { plan, period } = await req.json()
    const whopPlanId = PLAN_TO_WHOP_PLAN_ID[plan]?.[period as 'monthly' | 'annual']
    if (!whopPlanId) {
      return new Response(JSON.stringify({ error: 'plano inválido' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const apiKey = Deno.env.get('WHOP_API_KEY')
    if (!apiKey) {
      console.error('[whop-create-checkout-session] WHOP_API_KEY não configurado')
      return new Response(JSON.stringify({ error: 'not configured' }), {
        status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const res = await fetch('https://api.whop.com/api/v1/checkout_configurations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        // Fixa a versão da API para não partir outra vez sem aviso se o
        // Whop mudar o formato de resposta por omissão no futuro.
        'Api-Version-Date': '2026-11-25',
      },
      body: JSON.stringify({
        // v1 chama-se variant_id, não plan_id (o valor em si, "plan_...",
        // mantém-se igual, só o nome do campo no payload mudou).
        variant_id: whopPlanId,
        metadata: { user_id: user.id },
      }),
    })

    if (!res.ok) {
      const text = await res.text()
      console.error('[whop-create-checkout-session] erro do Whop:', res.status, text)
      return new Response(JSON.stringify({ error: 'erro ao criar sessão de checkout' }), {
        status: 502, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const session = await res.json()
    // purchase_url confirmado em teste real (payload da API), os outros dois
    // nomes ficam como rede de segurança caso o formato mude.
    const url = session.purchase_url ?? session.redirect_url ?? session.checkout_url ?? null
    return new Response(JSON.stringify({ url }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('[whop-create-checkout-session]', e)
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
})
