-- Hora opcional nos lembretes pessoais (pedido do Gustavo, 11/12, na tab
-- Agenda nova). Só para organizar/ordenar dentro do dia e mostrar como
-- badge, não muda a lógica do send-reminder-emails (continua a disparar
-- 1x por dia, baseado só na data, não na hora). Repetição semanal/mensal
-- fica fora de escopo, precisaria de uma tabela de regras à parte.
alter table public.personal_reminders
  add column if not exists reminder_time time;

comment on column public.personal_reminders.reminder_time is
  'Hora opcional do lembrete, só para organizar dentro do dia. Nulo = sem hora definida. Não afeta o envio do email de lembrete, que continua a disparar 1x/dia por data.';
