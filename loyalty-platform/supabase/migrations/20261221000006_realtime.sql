-- Live updates for the customer app: new notifications (points earned,
-- redeemed, offers) are streamed to the signed-in customer. Realtime applies
-- the same row-level security policies, so customers only receive their own rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      execute 'alter publication supabase_realtime add table public.notifications';
    end if;
  end if;
end $$;
