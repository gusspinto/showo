-- Auditoria de portfolio por IA (lead magnet).
-- Tabela acedida só por edge functions com service role.
-- RLS ligada sem políticas = deny-all para anon/authenticated.
-- Revoga também os GRANTs por omissão do Supabase, para que has_table_privilege
-- confirme que anon/authenticated não têm acesso nenhum.

create table if not exists public.portfolio_audits (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  input_text text not null,
  result jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'done', 'error')),
  claimed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists portfolio_audits_email_idx
  on public.portfolio_audits (email);

alter table public.portfolio_audits enable row level security;

revoke all on public.portfolio_audits from anon, authenticated;

comment on table public.portfolio_audits is
  'Análises de portfolio por IA pedidas pela página /auditoria-portfolio. Só service role; nunca exposta ao cliente diretamente.';
