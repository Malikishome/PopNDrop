-- The anon key is public in the browser bundle, so anon must not write to
-- `leads` directly: that would skip submit-lead's validation and rate
-- limiting. The submit-lead Edge Function (service_role, which bypasses RLS)
-- is the only inserter.
--
-- Run after submit-lead is deployed and the form calls it via
-- supabase.functions.invoke('submit-lead', ...).

alter table public.leads enable row level security;

-- Drop every policy that applies to anon/public/authenticated, whatever it
-- is named, so no direct-insert policy survives.
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'leads'
      and roles && array['anon', 'authenticated', 'public']::name[]
  loop
    execute format('drop policy %I on public.leads', pol.policyname);
  end loop;
end
$$;

revoke all on public.leads from anon, authenticated;

-- `leads` now has RLS on, no policies and no anon/authenticated privileges,
-- so only service_role can read or write it.
