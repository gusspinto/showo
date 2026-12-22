import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Anthropic from 'npm:@anthropic-ai/sdk@0.36.3'
import { getCorsHeaders, checkRateLimit, repairJson, logAiCost } from '../_shared/rateLimit.ts'

const MIN_TEXT_LENGTH = 200
const MODEL = 'claude-haiku-4-5-20251001'

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// Normaliza para comparar a frase devolvida pela IA contra o texto original,
// tolerando diferenças de espaços/pontuação, nunca de conteúdo.
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[“”"'‘’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function isLiteralQuote(quote: string, inputText: string): boolean {
  const normQuote = normalize(quote)
  if (normQuote.length < 5) return false
  return normalize(inputText).includes(normQuote)
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const allowed = await checkRateLimit(req, 'submit-portfolio-audit', 10)
  if (!allowed) {
    return new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  try {
    const { email, inputText } = await req.json()

    if (typeof email !== 'string' || !isValidEmail(email.trim())) {
      return new Response(JSON.stringify({ error: 'invalid_email' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }
    const cleanEmail = email.trim().toLowerCase()

    if (typeof inputText !== 'string' || inputText.trim().length < MIN_TEXT_LENGTH) {
      return new Response(JSON.stringify({ error: 'text_too_short' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }
    const cleanText = inputText.trim().slice(0, 12000)

    const { data: existing, error: existingError } = await supabase
      .from('portfolio_audits')
      .select('id, status')
      .eq('email', cleanEmail)
      .limit(1)
      .maybeSingle()

    if (existingError) throw existingError

    if (existing) {
      if (existing.status === 'done') {
        return new Response(JSON.stringify({ error: 'already_used', auditId: existing.id }), {
          status: 409, headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      // Tentativa anterior ficou pending/error (falha de IA ou crash a meio) —
      // não consome a análise grátis, deixa a pessoa tentar de novo. O filtro
      // neq('status','done') é verificado atomicamente pelo Postgres no momento
      // do delete, nunca com base na leitura de `existing` feita acima: se
      // entretanto outro pedido concorrente terminou e marcou a linha como
      // 'done', ou já a apagou, o delete afeta 0 linhas e tratamos como
      // already_used em vez de continuar e apagar um resultado pago.
      const { data: deleted, error: deleteError } = await supabase
        .from('portfolio_audits')
        .delete()
        .eq('id', existing.id)
        .neq('status', 'done')
        .select('id')
      if (deleteError) throw deleteError
      if (!deleted || deleted.length === 0) {
        const { data: concurrent } = await supabase
          .from('portfolio_audits')
          .select('id')
          .eq('email', cleanEmail)
          .maybeSingle()
        return new Response(JSON.stringify({ error: 'already_used', auditId: concurrent?.id ?? existing.id }), {
          status: 409, headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
    }

    const { data: inserted, error: insertError } = await supabase
      .from('portfolio_audits')
      .insert({ email: cleanEmail, input_text: cleanText, status: 'pending' })
      .select('id')
      .single()

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: concurrent } = await supabase
          .from('portfolio_audits')
          .select('id')
          .eq('email', cleanEmail)
          .maybeSingle()
        return new Response(JSON.stringify({ error: 'already_used', auditId: concurrent?.id ?? null }), {
          status: 409, headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      throw insertError
    }
    if (!inserted) throw new Error('insert failed')

    const auditId = inserted.id as string

    const prompt = `És um recrutador experiente que avalia portefólios/CVs de candidatos portugueses de forma direta e sem filtros.

O candidato colou o seguinte texto (CV, LinkedIn ou descrição do seu percurso):
"""
${cleanText}
"""

Analisa este texto e devolve APENAS um JSON (sem markdown, sem explicações) com exatamente estas chaves:

{
  "weakest_sentence": "<a frase MAIS FRACA de todo o texto, copiada LITERALMENTE, carácter a carácter, do texto acima — nunca parafraseada, nunca inventada, nunca resumida. Tem de ser um excerto que existe de facto dentro do texto fornecido.>",
  "eight_second_fail": "<numa frase direta, o que faz um recrutador desistir de ler este perfil nos primeiros 8 segundos>",
  "score": <número inteiro de 1 a 100, avaliando: clareza de resultados quantificados (números, percentagens, métricas concretas), especificidade de tecnologias/ferramentas nomeadas (vs. termos vagos), e ação própria e individual (ex: "eu liderei", "eu construí") em vez de linguagem coletiva vaga ("nós fizemos", "a equipa"). Texto genérico e sem números fica abaixo de 40. Texto específico, com métricas e ação própria clara, pode passar de 80.>,
  "percentile_label": "<frase qualitativa curta sobre como este texto se compara a outros que já viste, ex: 'entre os 20% mais fracos que já vimos' ou 'acima da média, mas ainda com espaço' — NUNCA inventes um número de amostra real (ex: 'de X perfis analisados'), é só linguagem qualitativa>"
}

Regra crítica e inegociável: "weakest_sentence" tem de ser uma cópia EXATA de uma frase que já está no texto do candidato. Não corrijas erros, não encurtes, não reescreves. Se não conseguires encontrar uma frase claramente fraca, escolhe a que achares mais fraca mesmo assim, mas copia-a literalmente.`

    let score: number, weakestSentence: string, eightSecondFail: string, percentileLabel: string

    try {
      const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') ?? '' })
      const message = await client.messages.create({
        model: MODEL,
        max_tokens: 800,
        messages: [{ role: 'user', content: prompt }],
      })
      logAiCost('portfolioAudit', MODEL, message.usage, null)

      const raw = (message.content[0] as { type: string; text: string }).text.trim()
      // repairJson troca aspas curvas por retas e travessões por hífenes às
      // cegas, o que parte JSON já válido quando uma string do próprio
      // JSON (aqui: uma frase citada do CV) contém esses caracteres, muito
      // comuns em texto colado do Word/PDF. Tenta primeiro um parse direto
      // do bloco {...} tal como veio da IA, sem essas substituições
      // agressivas, e só cai no repairJson (com as suas substituições) se
      // esse parse direto falhar — preserva o comportamento atual como
      // fallback, sem partir JSON que já estava bem formado.
      let parsed: Record<string, unknown>
      const directMatch = raw.match(/\{[\s\S]*\}/)
      try {
        if (!directMatch) throw new Error('sem bloco JSON')
        parsed = JSON.parse(directMatch[0])
      } catch {
        parsed = repairJson(raw)
      }

      weakestSentence = String(parsed.weakest_sentence ?? '')
      eightSecondFail = String(parsed.eight_second_fail ?? '')
      percentileLabel = String(parsed.percentile_label ?? '')
      score = Number(parsed.score)

      if (!weakestSentence || !eightSecondFail || !percentileLabel || !Number.isFinite(score)) {
        throw new Error('resposta da IA incompleta')
      }
      if (!isLiteralQuote(weakestSentence, cleanText)) {
        throw new Error('weakest_sentence não corresponde ao texto original')
      }
    } catch (aiError) {
      console.error('[submit-portfolio-audit] AI error:', aiError)
      // input_text também é limpo aqui: uma tentativa que falhou não
      // consome a análise grátis (outra pode começar com o mesmo email,
      // ver mais acima), por isso não há razão para manter o texto antigo.
      await supabase
        .from('portfolio_audits')
        .update({ status: 'error', input_text: '' })
        .eq('id', auditId)

      return new Response(JSON.stringify({ error: 'analysis_failed' }), {
        status: 502, headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    const result = {
      weakest_sentence: weakestSentence,
      eight_second_fail: eightSecondFail,
      score: Math.max(1, Math.min(100, Math.round(score))),
      percentile_label: percentileLabel,
    }

    // input_text já não é preciso depois daqui, só o resultado já calculado
    // é consultado a partir deste ponto (ver get-portfolio-audit). Limpar
    // agora em vez de guardar o CV completo indefinidamente.
    const { error: updateError } = await supabase
      .from('portfolio_audits')
      .update({ status: 'done', result, input_text: '' })
      .eq('id', auditId)

    if (updateError) throw updateError

    return new Response(JSON.stringify({ auditId }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('[submit-portfolio-audit]', e)
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
})
