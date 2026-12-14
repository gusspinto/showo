alter table public.personal_reminders
  add column if not exists category text;

comment on column public.personal_reminders.category is
  'Categoria livre, escrita pelo próprio utilizador (ex: "Estudo", "Cliente X"). Null = categoria genérica "Lembrete". Pedido do Gustavo 11/12: freelancers não fazem sentido com "Defesa"/"Tarefa" fixos, precisam de poder nomear as próprias categorias. Cor é atribuída de forma determinística pelo nome (hash), não guardada aqui.';
