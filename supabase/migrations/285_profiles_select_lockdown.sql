-- 2026-12-09: a política "Public read profiles" (USING true) deixa ler
-- qualquer LINHA de profiles, e `authenticated` tinha GRANT de SELECT em
-- colunas que nunca deviam ser legíveis entre utilizadores (phone,
-- is_admin, plan, stripe_customer_id, ics_token, whop_manage_url, email,
-- signup_*, onboarding_*, nudges, etc.) — RLS não restringe colunas, só
-- linhas, e o GRANT de coluna é a única coisa que fechava isto.
--
-- Confirmado ao vivo (impersonando o JWT de uma conta normal, não-admin):
-- conseguia ler o telefone, o token de calendário (ics_token) e a flag
-- is_admin de QUALQUER outro utilizador, só com uma conta grátis + a
-- consola do browser, sem curl, sem nada especial.
--
-- Corrigido: authenticated passa a só ter SELECT nas colunas "seguras para
-- todos" (a mesma lista que anon já tinha, usada pelas páginas de perfil
-- público /u/:username e por menções a outros utilizadores no dashboard).
-- O próprio utilizador lê os campos privados via get_own_profile(), o
-- admin via admin_get_all_profiles() — mesmo padrão já usado por
-- get_own_intent()/get_my_ics_token(), SECURITY DEFINER, corre com os
-- privilégios do dono da função, não do chamador.

-- 1. RPC: ler o próprio perfil por inteiro, ignorando os GRANTs de coluna.
CREATE OR REPLACE FUNCTION public.get_own_profile()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT to_jsonb(p) FROM public.profiles p WHERE p.id = auth.uid();
$function$;

REVOKE ALL ON FUNCTION public.get_own_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_own_profile() TO authenticated;

-- 2. RPC: Admin.jsx lia profiles com select direto, mesmos GRANTs amplos
-- de authenticated que esta migração fecha. is_admin()-gated, mesmo
-- padrão de admin_get_real_subscriber_ids/admin_delete_user.
CREATE OR REPLACE FUNCTION public.admin_get_all_profiles()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT * FROM public.profiles;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_all_profiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_all_profiles() TO authenticated;

-- 3. O bug real: aperta authenticated à mesma lista segura-para-todos que
-- anon já tinha.
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (
  account_type, area, available_for_work, avatar_url, banned_at, bio,
  company, company_description, company_industry, company_location,
  company_role, company_size, company_verified, company_website,
  created_at, full_name, id, linkedin_url, looking_for, occupation,
  organization_id, profile_appearance, profile_headline, profile_visibility,
  role, school, skills, total_xp, username
) ON public.profiles TO authenticated;

-- 4. Efeito colateral do passo 3: 10 políticas RLS (noutras tabelas
-- também) verificavam admin com um EXISTS inline a ler profiles.is_admin
-- diretamente. O Postgres verifica privilégios de coluna de forma
-- estática — todas as colunas referidas por QUALQUER policy aplicável ao
-- comando, mesmo que esse ramo nunca seja avaliado para a linha em causa.
-- Isso partiu operações comuns (um utilizador normal a atualizar o
-- próprio perfil, a apagar o próprio projeto, etc.) com "permission
-- denied for table profiles", porque is_admin deixou de ter SELECT para
-- authenticated. is_admin() já existe, é SECURITY DEFINER, corre com os
-- privilégios do dono da função — substitui o EXISTS inline em todo o
-- lado onde aparecia.
ALTER POLICY "Admin update profiles" ON public.profiles
  USING ((auth.uid() = id) OR is_admin());

ALTER POLICY "Admin delete profiles" ON public.profiles
  USING (is_admin());

ALTER POLICY "Admin update projects" ON public.projects
  USING (is_admin());

ALTER POLICY "Admin delete projects" ON public.projects
  USING (((auth.uid())::text = user_id) OR is_admin());

ALTER POLICY "Admin read invite codes" ON public.professor_invite_codes
  USING (is_admin());

ALTER POLICY "Admin read invite redemptions" ON public.professor_invite_redemptions
  USING (is_admin());

ALTER POLICY "Admins can read all" ON public.feature_interest
  USING (is_admin());

ALTER POLICY "Admins read all activity" ON public.activity_log
  USING (is_admin());

ALTER POLICY "ambassadors_admin_select" ON public.ambassadors
  USING (is_admin());

ALTER POLICY "admins can manage school_domains" ON public.school_domains
  USING (is_admin());
