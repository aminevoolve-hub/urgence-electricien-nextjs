-- =============================================================================
-- Function privileges: deny by default, then expose only the public API.
-- =============================================================================

revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

-- Used inside RLS policies (must be executable by the querying role)
grant execute on function
  public.is_staff(uuid), public.has_permission(uuid, text), public.is_org_admin(uuid),
  public.staff_branch_id(uuid), public.is_customer_of(uuid), public.my_customer_ids(),
  public.current_membership(uuid)
to authenticated;

-- Trigger functions run as table owner; nothing to grant.

-- Anonymous: app bootstrap only
grant execute on function public.get_public_app_config(text) to anon, authenticated;
grant execute on function public.normalize_phone(text) to anon, authenticated;

-- Customers (authenticated)
grant execute on function
  public.issue_qr_token(uuid),
  public.rewards_for_customer(uuid, uuid),
  public.register_push_token(text, text),
  public.request_account_deletion(text)
to authenticated;

-- Staff (permission checks are inside each function)
grant execute on function
  public.staff_lookup_customer(uuid, text),
  public.preview_earn(uuid, numeric, uuid),
  public.award_points(uuid, numeric, text, uuid, text, boolean, text),
  public.redeem_reward(uuid, uuid, text, uuid, numeric),
  public.reverse_transaction(uuid, text),
  public.adjust_points(uuid, integer, text, text),
  public.set_customer_status(uuid, public.customer_status, text),
  public.process_account_deletion(uuid, boolean),
  public.dashboard_summary(uuid, timestamptz, timestamptz, uuid),
  public.report_timeseries(uuid, timestamptz, timestamptz, text, uuid),
  public.report_reward_popularity(uuid, timestamptz, timestamptz, uuid),
  public.campaign_audience_size(uuid, jsonb),
  public.launch_campaign(uuid),
  public.campaign_performance(uuid),
  public.staff_recent_transactions(uuid, timestamptz, integer)
to authenticated;

-- Server-only (service_role key, used by Next.js route handlers and cron)
grant execute on function
  public.pos_award_points(uuid, text, numeric, text, text, text),
  public.expire_points(),
  public.launch_due_campaigns(),
  public.claim_pending_notifications(integer),
  public.mark_notification_push(uuid, public.push_status, text),
  public.delete_push_token(text)
to service_role;

-- ---------------------------------------------------------------------------
-- Optional: schedule background jobs with pg_cron when it is available
-- (enable it in Supabase: Database → Extensions → pg_cron).
-- The Next.js /api/cron route performs the same jobs if you prefer Vercel Cron.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('loyalty-expire-points', '15 2 * * *', 'select public.expire_points()');
    perform cron.schedule('loyalty-due-campaigns', '*/5 * * * *', 'select public.launch_due_campaigns()');
  end if;
end $$;
