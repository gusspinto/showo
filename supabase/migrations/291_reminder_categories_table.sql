create table if not exists public.reminder_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.reminder_categories enable row level security;

create policy "Own reminder categories" on public.reminder_categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.reminder_categories from public, anon;
grant select, insert, delete on public.reminder_categories to authenticated;

comment on table public.reminder_categories is
  'Lista de categorias próprias que o utilizador criou para os lembretes pessoais (ex: "Cliente X", "Estudo"). Pedido do Gustavo 11/12: dar para selecionar/adicionar/eliminar, não só escrever texto livre a cada lembrete. personal_reminders.category continua texto livre (não FK), para um lembrete antigo não desaparecer ao apagar a categoria da lista.';
