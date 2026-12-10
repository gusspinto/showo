-- email_sends.to_email guarda o endereço literal do destinatário e não era
-- limpo ao apagar a conta (só user_id ficava NULL via ON DELETE SET NULL).
-- Decisão do Gustavo 2026-12-10: limpar, não guardar email indefinidamente
-- depois de um pedido de eliminação de conta (RGPD, direito ao esquecimento).

-- Limpeza única das linhas já afetadas (68 em 2026-12-10, sem user_id há
-- contas apagadas entre 21/09 e 24/11). to_email é NOT NULL, por isso
-- substitui-se por string vazia em vez de NULL.
update public.email_sends
set to_email = ''
where user_id is null and to_email is not null and to_email != '';

-- Daqui em diante: delete_account_transfer() limpa o próprio to_email antes
-- de apagar auth.users, para nunca mais acumular.
create or replace function public.delete_account_transfer()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id text := auth.uid()::text;
  proj      record;
  new_owner text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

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

  delete from auth.users where id = auth.uid();
end;
$function$;
