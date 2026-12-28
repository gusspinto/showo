-- A auditoria de portfolio (email, até 12000 caracteres de CV, resultado)
-- nunca era limpa ao apagar a conta Showo, nem tinha expiração. Aprovado
-- explicitamente pelo Gustavo na revisão final da feature (2026-12-21).
-- Mesmo padrão já usado para email_sends.to_email (migração 287): apagar os
-- dados pessoais ligados a uma conta que pediu para ser apagada, não
-- guardá-los indefinidamente.

create or replace function public.delete_account_transfer()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id text := auth.uid()::text;
  v_email   text;
  proj      record;
  new_owner text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select email into v_email from auth.users where id = auth.uid();

  for proj in select id from projects where user_id = v_user_id loop
    select user_id into new_owner
    from project_collaborators
    where project_id = proj.id and status = 'accepted'
    order by created_at asc limit 1;

    if new_owner is not null then
      update projects set user_id = new_owner where id = proj.id;
      delete from project_collaborators where project_id = proj.id and user_id = new_owner;
    else
      delete from projects where id = proj.id;
    end if;
  end loop;

  update email_sends set to_email = '' where user_id = auth.uid();

  -- Apaga as auditorias já reclamadas por esta conta, e também as que
  -- correspondem ao mesmo email mas nunca chegaram a ser reclamadas (quem
  -- apaga a conta sem nunca ter aberto o link do resultado).
  delete from portfolio_audits
  where claimed_by = auth.uid()
     or (v_email is not null and lower(email) = lower(v_email));

  delete from auth.users where id = auth.uid();
end;
$function$;

comment on function public.delete_account_transfer() is
  'Apaga/transfere projetos e limpa dados pessoais (email_sends, portfolio_audits) antes de apagar a conta.';
