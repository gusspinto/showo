import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { identifyUser, resetAnalytics } from '../lib/analytics'
import { getPlan, remainingUses, resolvePlanId, PLAN_GATE_MESSAGES } from '../lib/plans'
import { toWebP } from '../lib/imageOptimize'

const AuthContext = createContext({})

async function persistGoogleAvatar(uid, googleUrl) {
  try {
    const res = await fetch(googleUrl)
    if (!res.ok) return null
    const blob = await toWebP(await res.blob())
    const ext = blob.type === 'image/webp' ? 'webp' : (blob.type === 'image/png' ? 'png' : 'jpg')
    const path = `${uid}/avatar.${ext}`
    const { error } = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: blob.type })
    if (error) return null
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    return data?.publicUrl ? `${data.publicUrl}?t=${Date.now()}` : null
  } catch { return null }
}

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [aiUsage, setAiUsage] = useState({})
  const [vagaApplicationsThisMonth, setVagaApplicationsThisMonth] = useState(0)
  const [reviewPopupEligibleProjectId, setReviewPopupEligibleProjectId] = useState(null)
  const [feedbackReply, setFeedbackReply] = useState(null)

  const fetchAiUsage = useCallback(async () => {
    const { data } = await supabase.rpc('get_ai_usage')
    if (data) setAiUsage(data)
  }, [])

  // Contagem direta da tabela candidaturas (não uma quota à parte) — é a
  // própria fonte de verdade de quantas vezes a pessoa já se candidatou
  // este mês, sem ter de manter um contador sincronizado.
  const fetchVagaApplications = useCallback(async (uid) => {
    const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0, 0, 0, 0)
    const { count } = await supabase.from('candidaturas').select('id', { count: 'exact', head: true })
      .eq('student_id', uid).gte('created_at', startOfMonth.toISOString())
    setVagaApplicationsThisMonth(count ?? 0)
  }, [])

  const fetchProfile = useCallback(async (uid) => {
    if (!uid) { setProfile(null); setAiUsage({}); resetAnalytics(); return }

    const PROFILE_SELECT = 'id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, occupation, plan, phone, organization_id, account_type, signup_country, course, academic_year, last_active_at, tour_seen_at, featured_popup_seen_at, potential_popup_seen_at, featured_week_seen, plan_expires_at, review_popup_seen_at, whop_manage_url, vsl_seen_at'
    const PROFILE_SELECT_LEGACY = 'id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, occupation, plan, phone, last_active_at, tour_seen_at, featured_popup_seen_at, potential_popup_seen_at, featured_week_seen, plan_expires_at, review_popup_seen_at, whop_manage_url'

    const [profileRes, userRes] = await Promise.all([
      supabase.from('profiles').select(PROFILE_SELECT).eq('id', uid).single(),
      supabase.auth.getUser(),
    ])
    const meta = userRes.data?.user?.user_metadata ?? {}
    let data = profileRes.data

    if (!data && profileRes.error && profileRes.error.code !== 'PGRST116') {
      // Fallback sem organization_id — migration 056 pode ainda não estar aplicada
      const { data: fallbackData, error: fallbackErr } = await supabase
        .from('profiles').select(PROFILE_SELECT_LEGACY).eq('id', uid).single()
      if (fallbackErr && fallbackErr.code !== 'PGRST116') {
        // Erro real (400/rede/sessão a estabilizar logo após login). NÃO
        // definir profile como null — isso deixava as páginas a fazer
        // profile.role a rebentar ("algo correu mal"). Propaga para quem
        // chama voltar a tentar.
        throw fallbackErr
      }
      data = fallbackData ?? null
    }

    if (!data) {
      // A linha de perfil é criada no servidor por um trigger (migração 115/120).
      // Este INSERT é uma rede de segurança para quando o trigger ainda não
      // correu (a query dispara no SIGNED_IN antes de a linha estar visível,
      // p.ex. logo a seguir à confirmação de email) ou falhou. Tem de ser
      // INSERT e não upsert: o upsert vira INSERT ... ON CONFLICT DO UPDATE, e
      // o Postgres exige UPDATE em `role` e `id` — que `authenticated` não tem
      // (migração 100) → 403. As colunas têm de espelhar exatamente as do
      // trigger (id, full_name, role, avatar_url); `company`/`school` não
      // existem em profiles e faziam este INSERT rebentar sempre.
      const PROFILE_COLS = 'id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, plan'
      const { data: created, error: createErr } = await supabase
        .from('profiles')
        .insert({ id: uid, full_name: meta.full_name ?? meta.name ?? null, role: 'aluno', avatar_url: (meta.avatar_url ?? meta.picture ?? '').replace(/=s\d+-c$/, '=s400-c') || null })
        .select(PROFILE_COLS)
        .single()
      if (createErr?.code === '23505') {
        // Corrida com o trigger (ou outra aba) — a linha já existe, relê.
        const { data: reread } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', uid).single()
        data = reread
      } else if (!createErr) {
        data = created
        if (data) localStorage.setItem(`showo_needs_role_${uid}`, '1')
      }
    }

    if (!data) {
      // Ainda sem linha de perfil: o trigger está em atraso/a falhar e o
      // INSERT de segurança não pegou. NÃO seguir com profile=null — as
      // páginas fazem profile.role e rebentam (ecrã branco logo a seguir à
      // confirmação de email). Lança para o loadProfile tentar de novo com
      // recuo; normalmente a linha aparece na 2.ª/3.ª tentativa.
      const notReady = new Error('perfil ainda não disponível')
      notReady.code = 'PROFILE_NOT_READY'
      throw notReady
    }

    // Ações pendentes do registo, guardadas nos metadados. Uma falha aqui
    // (RPC/rede) não pode impedir o perfil de ser aplicado — senão as
    // páginas ficam com profile=null e rebentam. Correm noutra tentativa.
    //
    // Confirmado em produção: 25 de 35 registos por email ficaram sem
    // telefone gravado, apesar de o formulário o pedir e exigir. A causa era
    // aqui — `updateUser({ pending_phone: null })` corria sempre, mesmo
    // quando o UPDATE em profiles não afetava nenhuma linha (perfil ainda
    // não criado pelo trigger nesse instante) ou falhava por outro motivo.
    // A bandeira desaparecia e o valor perdia-se para sempre, sem próxima
    // tentativa possível — e a pessoa ficava depois barrada pelo PhoneGate a
    // pedir de novo o que já tinha escrito no registo. Corrige-se só
    // limpando a bandeira quando a escrita confirma mesmo uma linha afetada.
    try {
    if (data && meta) {
      if (meta.pending_class_code) {
        const { data: regResult } = await supabase.rpc('register_institutional_student', {
          p_class_code: meta.pending_class_code,
          p_email: userRes.data?.user?.email,
        })
        if (regResult?.ok) {
          const { data: refreshed } = await supabase.from('profiles').select('id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, plan, phone, account_type, organization_id').eq('id', uid).single()
          if (refreshed) data = refreshed
          await supabase.auth.updateUser({ data: { pending_class_code: null } })
        } else {
          console.warn('[auth] pending_class_code falhou, mantém-se para a próxima tentativa:', regResult?.reason)
        }
      }
      if (meta.pending_invite_code) {
        const { error: inviteErr } = await supabase.rpc('redeem_professor_invite_code', {
          p_code: meta.pending_invite_code,
          p_full_name: meta.full_name ?? '',
          p_school: meta.pending_school ?? '',
        })
        if (!inviteErr) {
          const { data: refreshed } = await supabase.from('profiles').select('id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, plan, phone, account_type, organization_id').eq('id', uid).single()
          if (refreshed) data = refreshed
          await supabase.auth.updateUser({ data: { pending_invite_code: null, pending_school: null } })
        } else {
          console.warn('[auth] pending_invite_code falhou, mantém-se para a próxima tentativa:', inviteErr.message)
        }
      }
      if (meta.pending_partner_token) {
        const { error: partnerErr } = await supabase.rpc('claim_partner_company_invite', { p_token: meta.pending_partner_token })
        if (!partnerErr) {
          const { data: refreshed } = await supabase.from('profiles').select('id, username, full_name, bio, is_admin, banned_at, role, avatar_url, available_for_work, linkedin_url, skills, monthly_report_opt_in, area, plan, phone, account_type, organization_id').eq('id', uid).single()
          if (refreshed) data = refreshed
          await supabase.auth.updateUser({ data: { pending_partner_token: null } })
        } else {
          console.warn('[auth] pending_partner_token falhou, mantém-se para a próxima tentativa:', partnerErr.message)
        }
      }
      if (meta.pending_phone) {
        const { data: upd, error: phoneErr } = await supabase.from('profiles').update({ phone: meta.pending_phone }).eq('id', uid).select('id')
        if (!phoneErr && upd?.length) {
          await supabase.auth.updateUser({ data: { pending_phone: null } })
          // `data` foi lido antes desta escrita — reflete-a já em memória, senão
          // o perfil no estado fica com o valor antigo até um refresh futuro.
          if (data) data = { ...data, phone: meta.pending_phone }
        } else {
          console.warn('[auth] pending_phone falhou, mantém-se para a próxima tentativa:', phoneErr?.message)
        }
      }
      if (meta.pending_occupation) {
        const { data: upd, error: occErr } = await supabase.from('profiles').update({ occupation: meta.pending_occupation }).eq('id', uid).select('id')
        if (!occErr && upd?.length) {
          await supabase.auth.updateUser({ data: { pending_occupation: null } })
          // Sem isto o OccupationGate volta a pedir a ocupação que o registo já
          // gravou — o `data` local ainda a tinha a null.
          if (data) data = { ...data, occupation: meta.pending_occupation }
        } else {
          console.warn('[auth] pending_occupation falhou, mantém-se para a próxima tentativa:', occErr?.message)
        }
      }
      // Gravados aqui (não no Register) porque isto corre sempre que há
      // sessão, incluindo depois de confirmação de email por outro
      // caminho — o update direto no Register só corria num dos fluxos.
      if (meta.pending_signup_referrer || meta.pending_signup_utm_source) {
        const patch = { signup_referrer: meta.pending_signup_referrer || null, signup_utm_source: meta.pending_signup_utm_source || null }
        const { data: upd, error: refErr } = await supabase.from('profiles').update(patch).eq('id', uid).select('id')
        if (!refErr && upd?.length) {
          await supabase.auth.updateUser({ data: { pending_signup_referrer: null, pending_signup_utm_source: null } })
          if (data) data = { ...data, ...patch }
        } else {
          console.warn('[auth] pending_signup_referrer falhou, mantém-se para a próxima tentativa:', refErr?.message)
        }
      }
    }
    } catch (e) {
      console.warn('[auth] ação pendente falhou, tenta na próxima:', e?.message)
    }

    // resolvePlanId precisa disto para distinguir Escola Plus de Escola Pro —
    // organizations.plan não vem no select de profiles (não há FK embutida).
    if (data?.organization_id) {
      const { data: org } = await supabase.from('organizations').select('plan, name').eq('id', data.organization_id).single()
      if (org) data = { ...data, organization_plan: org.plan, organization_name: org.name }
    }

    // intended_use/pap_timing/heard_from não têm GRANT SELECT (migrações
    // 178/181) — não são dados de perfil público como occupation/area, só
    // sinais internos para os gates de onboarding (App.jsx) saberem se já
    // perguntaram. Por isso via RPC SECURITY DEFINER (179), não um select
    // direto: devolve só a linha do próprio, mesmo padrão do
    // get_ai_usage(). Só para conta Individual — é a mesma condição do
    // OccupationGate, escola/professor não precisam.
    if (data && data.role === 'aluno' && !data.organization_id) {
      const { data: intent } = await supabase.rpc('get_own_intent')
      if (intent) data = { ...data, intended_use: intent.intended_use, pap_timing: intent.pap_timing, heard_from: intent.heard_from }
    }

    setProfile(data ?? null)
    if (data) {
      identifyUser(userRes.data?.user, data)
      const storedRef = localStorage.getItem('showo_ref')
      if (storedRef && !data.referred_by) {
        supabase.rpc('claim_referral', { code: storedRef }).then(() => localStorage.removeItem('showo_ref'))
      }
      const now = new Date()
      const ts = now.toISOString()
      supabase.from('profiles').update({ last_active_at: ts, last_action: 'login' }).eq('id', uid).then(() => {})
      // Um registo em activity_log por dia de calendário, não por carregamento
      // de página. fetchProfile corre em todo o INITIAL_SESSION/SIGNED_IN (ver
      // onAuthStateChange abaixo), ou seja, em cada separador aberto ou
      // refresh com sessão guardada. Um dedupe no cliente (comparar
      // last_active_at antes de inserir) tem uma condição de corrida: duas
      // tabs a abrir ao mesmo tempo leem o mesmo last_active_at antigo e
      // inserem as duas. A deduplicação real está num índice único em BD
      // (migração 203), esta RPC só faz insert + ON CONFLICT DO NOTHING.
      supabase.rpc('record_login').then(() => {})
      const freshGoogleAvatar = (meta.avatar_url ?? meta.picture ?? '').replace(/=s\d+-c$/, '=s400-c')
      if (freshGoogleAvatar && (data.avatar_url?.includes('googleusercontent.com') || !data.avatar_url)) {
        persistGoogleAvatar(uid, freshGoogleAvatar).then(permanent => {
          if (permanent) {
            supabase.from('profiles').update({ avatar_url: permanent }).eq('id', uid).then(() => {})
            setProfile(prev => prev ? { ...prev, avatar_url: permanent } : prev)
          }
        })
      }
      fetchAiUsage()
      fetchVagaApplications(uid)
      // signup_country/signup_city existiam na BD e já eram lidos em todo o
      // lado (Admin.jsx), mas nunca escritos em lado nenhum. O comentário em
      // Register.jsx já previa fazer isto aqui, "no primeiro login real",
      // mas ninguém tinha implementado a chamada. ipwho.is: geolocalização
      // por IP gratuita, sem chave, HTTPS. Falha silenciosa é aceitável, não
      // é crítico para nada, por isso timeout curto e sem retry.
      if (!data.signup_country) {
        fetch('https://ipwho.is/', { signal: AbortSignal.timeout(4000) })
          .then(r => r.json())
          .then(geo => {
            if (!geo?.success || !geo.country) return
            supabase.from('profiles')
              .update({ signup_country: geo.country, signup_city: geo.city ?? null })
              .eq('id', uid)
              .then(() => {})
          })
          .catch(() => {})
      }
    }
  }, [fetchAiUsage, fetchVagaApplications])

  useEffect(() => {
    let cancelled = false
    let sawInitial = false
    let lastUid = undefined

    // Lê o perfil com re-tentativas. Logo após o login a sessão ainda está
    // a assentar e uma query pode falhar (400/rede) — em vez de rebentar,
    // tenta de novo com backoff curto.
    async function loadProfile(u, attempt = 0) {
      if (cancelled) return
      try {
        await fetchProfile(u?.id)
        if (!sawInitial && !cancelled) { sawInitial = true; setLoading(false) }
      } catch {
        if (u?.id && attempt < 5 && !cancelled) {
          setTimeout(() => loadProfile(u, attempt + 1), 500 + attempt * 500)
        } else if (!sawInitial && !cancelled) {
          // Desistimos — pelo menos não deixa o loader eterno.
          sawInitial = true; setLoading(false)
        }
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user ?? null
      setUser(u)

      // Só um refresh de token / update de metadados — a sessão não mudou
      // de dono. Não relê o perfil (evita loops).
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return

      // Mesmo utilizador (ex: INITIAL_SESSION seguido de SIGNED_IN no
      // arranque) — não relê outra vez.
      if (u?.id && u.id === lastUid) return
      lastUid = u?.id ?? null

      // NUNCA chamar métodos do supabase-js de forma síncrona dentro deste
      // callback — ele segura um lock interno e chamadas aqui entram em
      // deadlock (refresh de token falha → logout sozinho; queries penduram
      // → "algo correu mal"). Adiar para fora do callback.
      setTimeout(() => loadProfile(u), 0)

      // Só Register.jsx (email/password) disparava o email de boas-vindas —
      // quem entra por Google nunca passava por ali e nunca o recebia.
      // A função já é idempotente (verifica profiles.welcome_email_sent),
      // por isso é seguro chamar sempre num SIGNED_IN real, qualquer que
      // seja o método — nunca duplica para quem já o recebeu.
      if (event === 'SIGNED_IN' && u) {
        setTimeout(() => { supabase.functions.invoke('send-welcome-email').catch(() => {}) }, 0)
      }
    })

    return () => { cancelled = true; subscription.unsubscribe() }
  }, [fetchProfile])

  // Heartbeat de "online" — sem isto, last_active_at só é escrito no login
  // (acima), fica parado o resto da sessão, e qualquer janela de "online
  // agora" no Admin fica errada: alguém a usar a app agora mesmo, mas que
  // entrou há 20 min, aparecia como offline. Atualiza a cada 3 min, só com
  // o separador visível (não gasta nada com a pessoa a fazer outra coisa
  // ou com o portátil fechado) — é um UPDATE de uma linha por PK, sem IA
  // nenhuma envolvida, custo irrelevante mesmo com muitos utilizadores.
  useEffect(() => {
    if (!user?.id) return
    function beat() {
      if (document.visibilityState !== 'visible') return
      supabase.from('profiles').update({ last_active_at: new Date().toISOString() }).eq('id', user.id).then(() => {})
    }
    const id = setInterval(beat, 3 * 60 * 1000)
    document.addEventListener('visibilitychange', beat)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', beat) }
  }, [user?.id])

  // Pop-up de avaliação (checklist de growth, sugestão do Savvy Growth):
  // movido de StudentDashboard.jsx para aqui (19/11) porque só disparava
  // dentro da dashboard, e o heartbeat de "online" acima (last_active_at)
  // provava que muita gente usa a app sem nunca passar por lá (vai direto
  // a /explorar, /mensagens, ou a um link de projeto). Query leve, só
  // confirma SE existe algum projeto elegível, não traz a lista toda como
  // a dashboard precisa para os cartões. Dispara uma única vez na vida da
  // conta, score >= 41 (critério real, igual ao que já estava na
  // dashboard, o comentário antigo em ReviewPopupModal.jsx que dizia >=71
  // estava desatualizado).
  useEffect(() => {
    if (!profile?.id || profile.review_popup_seen_at) { setReviewPopupEligibleProjectId(null); return }
    let cancelled = false
    supabase
      .from('projects')
      .select('id')
      .eq('user_id', profile.id)
      .eq('entry_kind', 'full')
      .gte('score', 41)
      .limit(1)
      .then(({ data }) => {
        if (!cancelled && data?.length) setReviewPopupEligibleProjectId(data[0].id)
      })
    return () => { cancelled = true }
  }, [profile?.id, profile?.review_popup_seen_at])

  async function markReviewPopupSeen() {
    if (!profile?.id || profile.review_popup_seen_at) return
    setReviewPopupEligibleProjectId(null)
    await supabase.from('profiles').update({ review_popup_seen_at: new Date().toISOString() }).eq('id', profile.id)
    refreshProfile()
  }

  // Pop-up de resposta a feedback (20/11): quando o Gustavo responde a um
  // feedback enviado por alguém (feedback.admin_reply), a pessoa vê a
  // resposta como popup na próxima vez que usar a app. Uma query leve, só
  // a resposta mais recente ainda não vista, feita por conta (não por
  // página, ao contrário do popup de avaliação), porque uma resposta a um
  // feedback merece aparecer em qualquer sítio, não só em páginas "calmas".
  useEffect(() => {
    if (!profile?.id) { setFeedbackReply(null); return }
    let cancelled = false
    supabase
      .from('feedback')
      .select('id, admin_reply')
      .eq('user_id', profile.id)
      .not('admin_reply', 'is', null)
      .is('admin_reply_seen_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!cancelled && data?.length) setFeedbackReply(data[0])
      })
    return () => { cancelled = true }
  }, [profile?.id])

  async function markFeedbackReplySeen() {
    if (!feedbackReply?.id) return
    const id = feedbackReply.id
    setFeedbackReply(null)
    await supabase.rpc('mark_feedback_reply_seen', { p_feedback_id: id })
  }

  async function signOut() {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setAiUsage({})
  }

  async function refreshProfile() {
    const { data: { user: current } } = await supabase.auth.getUser()
    if (current) return fetchProfile(current.id)
  }

  const isAdmin         = profile?.is_admin === true
  const isSchoolAccount = !!profile?.organization_id
  const planId          = resolvePlanId(profile)
  const plan            = getPlan(planId)

  // O `feature` vai dentro da própria mensagem — assim o PlanGateModal sabe para que
  // feature mostrar o ganho de upgrade sem cada chamador ter de passar isso à parte.
  function withFeature(feature, msg) {
    return msg ? { ...msg, feature } : msg
  }

  function checkGate(feature, projectCount) {
    if (feature === 'maxProjects') {
      const allowed = projectCount < plan.maxProjects
      return { allowed, message: allowed ? null : withFeature(feature, PLAN_GATE_MESSAGES.maxProjects(planId)) }
    }
    if (feature === 'internshipPage' || feature === 'weeklyRecap' || feature === 'cleanLink' || feature === 'githubSync') {
      const allowed = plan.career[feature] === true
      return { allowed, message: allowed ? null : withFeature(feature, PLAN_GATE_MESSAGES[feature]?.()) }
    }
    if (feature === 'vagaApplication') {
      const gate = checkGate('internshipPage')
      if (!gate.allowed) return gate
      const limit = plan.career.maxApplicationsPerMonth ?? 0
      const allowed = vagaApplicationsThisMonth < limit
      return { allowed, remaining: Math.max(0, limit - vagaApplicationsThisMonth), limit, message: allowed ? null : withFeature(feature, PLAN_GATE_MESSAGES.vagaApplication(planId)) }
    }
    if (feature === 'projectFiles') {
      const allowed = (plan.files?.maxProjectMB ?? 0) > 0
      return {
        allowed,
        maxProjectMB: plan.files?.maxProjectMB ?? 0,
        maxAccountMB: plan.files?.maxAccountMB ?? null,
        message: allowed ? null : withFeature(feature, PLAN_GATE_MESSAGES.projectFiles()),
      }
    }
    const limit = plan.ai[feature] ?? 0
    const remaining = remainingUses(planId, feature, aiUsage)
    const allowed = remaining > 0
    return { allowed, remaining, limit, message: allowed ? null : withFeature(feature, PLAN_GATE_MESSAGES[feature]?.(planId)) }
  }

  // narrative and exportPptx run entirely client-side — no edge function ever
  // calls check_ai_limit for them, so usage has to be recorded here instead.
  // Every other feature is already incremented server-side inside its edge
  // function call; calling consume_ai_usage again for those would double-count.
  const LOCAL_AI_FEATURES = new Set(['narrative', 'exportPptx'])

  // After a successful AI call, refresh usage from server
  async function consumeAI(feature) {
    if (LOCAL_AI_FEATURES.has(feature)) {
      await supabase.rpc('consume_ai_usage', { p_feature: feature })
    }
    await fetchAiUsage()
  }

  // Best-effort funnel tracking (nudge shown/clicked, checkout started) —
  // never blocks the UI if it fails, this is purely for the admin funnel view.
  function logFunnelEvent(event, feature = null, projectId = null) {
    if (!user) return
    supabase.from('funnel_events').insert({ user_id: user.id, event, feature, project_id: projectId }).then(() => {})
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signOut, refreshProfile, isAdmin, plan, planId, isSchoolAccount, checkGate, consumeAI, aiUsage, refreshAiUsage: fetchAiUsage, vagaApplicationsThisMonth, refreshVagaApplications: () => user?.id && fetchVagaApplications(user.id), logFunnelEvent, reviewPopupEligibleProjectId, markReviewPopupSeen, feedbackReply, markFeedbackReplySeen }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
