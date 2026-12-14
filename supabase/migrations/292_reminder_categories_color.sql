alter table public.reminder_categories
  add column if not exists color text not null default '#2dd4bf';

comment on column public.reminder_categories.color is
  'Cor escolhida pelo próprio utilizador (hex), pedido do Gustavo 11/12: antes era so atribuida por hash do nome, agora escolhe-se ao criar/editar a categoria.';

-- A migração 291 só tinha grant de select/insert/delete; update é preciso
-- para a pessoa poder mudar a cor de uma categoria já criada.
grant update on public.reminder_categories to authenticated;
