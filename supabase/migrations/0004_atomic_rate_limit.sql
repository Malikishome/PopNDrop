-- Makes the submit-lead rate limit atomic and self-pruning.
--
-- Before: the Edge Function read the last hour of lead_submission_log, decided,
-- then inserted a row, as three separate calls. Concurrent requests from one IP
-- could all read "under the limit" before any of them inserted, and nothing
-- ever deleted old rows (or the IPs in them).
--
-- Now one function does it all in a single transaction. It is called only by
-- the submit-lead Edge Function (service_role).
--
-- Run this in the Supabase SQL editor BEFORE deploying the new submit-lead
-- (`supabase functions deploy submit-lead`). The new function calls this one,
-- so deploying it first makes every submission fail with a 500.

create or replace function public.check_and_log_submission(
  p_ip text,
  p_max_per_hour int,
  p_min_gap_seconds int
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  recent_count int;
  newest timestamptz;
begin
  -- Calls for the same IP queue here until the other transaction commits, so
  -- two simultaneous requests cannot both pass the check below.
  perform pg_advisory_xact_lock(hashtext(p_ip));

  -- Only the last hour is ever read; keep a day of history, then drop it.
  delete from public.lead_submission_log
  where created_at < now() - interval '1 day';

  select count(*), max(created_at)
    into recent_count, newest
  from public.lead_submission_log
  where ip = p_ip
    and created_at >= now() - interval '1 hour';

  if recent_count >= p_max_per_hour then
    return false;
  end if;

  if newest is not null
     and extract(epoch from (now() - newest)) < p_min_gap_seconds then
    return false;
  end if;

  insert into public.lead_submission_log (ip) values (p_ip);
  return true;
end;
$$;

-- Only the Edge Function (service_role) may call it, matching how the log
-- table itself is locked down in 0001 and 0002. Supabase can auto-grant new
-- functions to anon and authenticated, so revoke those explicitly: the anon
-- key is public, and anyone holding it could otherwise call this through the
-- REST API with any IP and use up that IP's limit.
revoke all on function public.check_and_log_submission(text, int, int)
  from public, anon, authenticated;
grant execute on function public.check_and_log_submission(text, int, int) to service_role;

-- The function prunes old rows, but 0002 granted service_role only select and
-- insert on the log table. Without this, the prune fails with "permission
-- denied" and every submission returns a 500 (the SQL editor runs as postgres,
-- so it hides the problem). Granting is idempotent, so it is safe to re-run.
grant delete on public.lead_submission_log to service_role;
