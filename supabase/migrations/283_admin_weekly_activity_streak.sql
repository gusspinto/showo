-- O "Maior streak semanal" no Admin usava profiles.weekly_checkin_streak,
-- que não é um streak de atividade: é o contador de send-weekly-checkin,
-- que SOBE a cada email de reativação ignorado e ZERA quando a pessoa
-- volta a entrar (ver index.ts dessa function). Confirmado contra a BD
-- a 2/12: os utilizadores com streak=4 (o máximo) têm todos last_active_at
-- de meses atrás, são as contas mais mortas, não as mais ativas. O Admin
-- mostrava exatamente o oposto do que o nome dava a entender.
--
-- Esta função calcula o streak real: semanas consecutivas (a contar da
-- atual, ou da anterior se esta ainda não tiver entrada) com pelo menos
-- uma entrada no diário, mesmo critério e mesma semana-base (segunda-feira,
-- date_trunc('week', ...) já trunca à segunda por omissão no Postgres) que
-- computeWeekStreak em src/lib/journal.js, usado no dashboard do próprio
-- utilizador. Por utilizador (todos os projetos juntos), não por projeto.
CREATE OR REPLACE FUNCTION public.admin_get_weekly_activity_streak()
RETURNS TABLE(user_id uuid, streak_weeks integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  this_week date := date_trunc('week', now())::date;
  u uuid;
  cursor_week date;
  streak integer;
  has_week boolean;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  FOR u IN SELECT DISTINCT j.user_id FROM public.project_journal_entries j
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM public.project_journal_entries j2
      WHERE j2.user_id = u AND date_trunc('week', j2.created_at)::date = this_week
    ) INTO has_week;

    IF has_week THEN
      cursor_week := this_week;
    ELSE
      cursor_week := this_week - 7;
    END IF;

    streak := 0;
    LOOP
      SELECT EXISTS (
        SELECT 1 FROM public.project_journal_entries j3
        WHERE j3.user_id = u AND date_trunc('week', j3.created_at)::date = cursor_week
      ) INTO has_week;
      EXIT WHEN NOT has_week;
      streak := streak + 1;
      cursor_week := cursor_week - 7;
    END LOOP;

    user_id := u;
    streak_weeks := streak;
    RETURN NEXT;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_weekly_activity_streak() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_weekly_activity_streak() TO authenticated;
