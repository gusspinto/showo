revoke all on function public.admin_create_ambassador(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.admin_create_ambassador(uuid, text, numeric) to authenticated;

revoke all on function public.admin_create_organization(text, text, text) from public, anon, authenticated;
grant execute on function public.admin_create_organization(text, text, text) to authenticated;

revoke all on function public.admin_delete_project(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_project(uuid) to authenticated;

revoke all on function public.admin_delete_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;

revoke all on function public.admin_get_activation_funnel(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_activation_funnel(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_activity_stats(integer) from public, anon, authenticated;
grant execute on function public.admin_get_activity_stats(integer) to authenticated;

revoke all on function public.admin_get_ai_cost_breakdown(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_ai_cost_breakdown(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_ai_cost_by_user(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_ai_cost_by_user(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_ai_usage_summary(text) from public, anon, authenticated;
grant execute on function public.admin_get_ai_usage_summary(text) to authenticated;

revoke all on function public.admin_get_billing_summary(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_billing_summary(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_checkout_funnel(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_checkout_funnel(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_checkout_redirects(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_checkout_redirects(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_finance_summary(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_finance_summary(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_funnel_summary(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_funnel_summary(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_gta_entries() from public, anon, authenticated;
grant execute on function public.admin_get_gta_entries() to authenticated;

revoke all on function public.admin_get_journal_coverage() from public, anon, authenticated;
grant execute on function public.admin_get_journal_coverage() to authenticated;

revoke all on function public.admin_get_journal_stats() from public, anon, authenticated;
grant execute on function public.admin_get_journal_stats() to authenticated;

revoke all on function public.admin_get_project_shares(timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_get_project_shares(timestamp with time zone) to authenticated;

revoke all on function public.admin_get_real_subscriber_ids() from public, anon, authenticated;
grant execute on function public.admin_get_real_subscriber_ids() to authenticated;

revoke all on function public.admin_get_retention_snapshot() from public, anon, authenticated;
grant execute on function public.admin_get_retention_snapshot() to authenticated;

revoke all on function public.admin_get_users() from public, anon, authenticated;
grant execute on function public.admin_get_users() to authenticated;

revoke all on function public.admin_get_weekly_activity_streak() from public, anon, authenticated;
grant execute on function public.admin_get_weekly_activity_streak() to authenticated;

revoke all on function public.admin_mark_gta_bonus_granted(uuid) from public, anon, authenticated;
grant execute on function public.admin_mark_gta_bonus_granted(uuid) to authenticated;

revoke all on function public.admin_set_company_verified(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_company_verified(uuid, boolean) to authenticated;

revoke all on function public.admin_set_user_role(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

revoke all on function public.admin_update_organization(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_organization(uuid, text, text, text) to authenticated;
