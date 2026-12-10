-- Auditoria RGPD/segurança de 2026-12-10, a seguir ao fecho da exposição de
-- profiles (migração 285). Dois achados menores, nenhum exploravel hoje
-- (RLS por dono já bloqueava), mas que deixavam access_token/refresh_token
-- do GitHub e do Google Calendar legíveis por authenticated/anon ao nível
-- de GRANT de coluna, igual ao padrão já corrigido em profiles.

-- github_connections e google_calendar_tokens tinham GRANT de tabela
-- (não por coluna) a authenticated, o que inclui access_token/refresh_token.
-- REVOKE da tabela toda e re-GRANT só nas colunas seguras.
revoke select on public.github_connections from anon, authenticated;
grant select (user_id, github_login, expires_at, scopes, created_at, updated_at)
  on public.github_connections to authenticated;

revoke select on public.google_calendar_tokens from anon, authenticated;
grant select (user_id, expires_at, calendar_id, connected_at)
  on public.google_calendar_tokens to authenticated;

-- gta_bonus_candidates é uma VIEW (não tabela, não aceita ENABLE ROW
-- LEVEL SECURITY) que expõe full_name. Já não tinha GRANT a anon/
-- authenticated, mas reforçar explicitamente para não depender do
-- comportamento por omissão do Postgres em views novas.
revoke all on public.gta_bonus_candidates from public, anon, authenticated;
