-- find_user_by_email(text) (033_xp_and_invite_rpc.sql) nunca teve REVOKE
-- FROM PUBLIC/anon na criação, só GRANT EXECUTE TO authenticated. Mesmo
-- padrão das funções admin_* já corrigidas (lições de 11/11 e 07/12):
-- o Postgres dá EXECUTE a PUBLIC por omissão, o que cobre anon. Confirmado
-- com has_function_privilege: anon conseguia mesmo chamar sem sessão,
-- devolvendo o id de qualquer conta a partir de um email adivinhado, sem
-- rate limit nenhum. Zero caminhos no código (frontend, edge functions,
-- api/*.js) chamam esta função hoje; o GRANT a authenticated mantém-se
-- porque é a intenção original (lookup de convite logado), só o anon fecha.
revoke execute on function public.find_user_by_email(text) from public, anon;
