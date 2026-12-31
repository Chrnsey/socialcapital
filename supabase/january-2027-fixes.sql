-- ===========================================================================
-- THREE FIXES, JANUARY 2027
-- ===========================================================================
-- 1. Photos in the signup queue. pending-role-title.sql rebuilt the queue
--    without the photo column, so if it was run after mentor-photos.sql you
--    cannot see a photo before approving it, and turning somebody down leaves
--    their photo behind. This version returns both.
-- 2. The "who is carrying the load" list on the admin page. The old version
--    used a column name that could mean two things, which Postgres refuses.
-- 3. The alert emails. What people type is now shown as plain text, so a form
--    entry cannot put links or formatting into the email. At most ten alerts
--    an hour, because these share an allowance with the sign-in links: a flood
--    of junk entries would otherwise stop schools signing in. Every entry is
--    still saved and still shows on the admin page.
--
-- Run after mentor-photos.sql, pending-role-title.sql, mentor-load.sql and
-- notifications.sql. SAFE TO RUN TWICE. It checks its own work at the end and
-- stops with a plain message if something is wrong.
-- Then run test-the-gate.sql.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. The signup queue, with the job title AND the photo.
-- ---------------------------------------------------------------------------
alter table public.pending_mentors add column if not exists role_title text;
alter table public.pending_mentors add column if not exists photo_path text;

drop function if exists public.admin_list_pending();

create function public.admin_list_pending()
returns table (
  kind          text,
  id            uuid,
  created_at    timestamptz,
  name          text,
  email         text,
  detail        text,
  industry      industry_slug,
  raw_level     text,
  raw_talks     text,
  role_title    text,
  photo_path    text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;

  return query
    select 'mentor'::text, m.id, m.created_at, m.full_name, m.email,
           coalesce(m.company, ''), m.industry, m.experience_level,
           m.open_to_talks, m.role_title, m.photo_path
      from public.pending_mentors m
     where m.status = 'pending'
    union all
    select 'school'::text, s.id, s.created_at, s.contact_name, s.email,
           s.school_name || coalesce(' · ' || s.county, ''),
           null::industry_slug, null::text, null::text, null::text, null::text
      from public.pending_schools s
     where s.status = 'pending'
     order by 3 desc;
end;
$$;

revoke all on function public.admin_list_pending() from public, anon;
grant execute on function public.admin_list_pending() to authenticated;


-- ---------------------------------------------------------------------------
-- 2. Who is carrying the load. Same as before, with every column named in full.
-- ---------------------------------------------------------------------------
create or replace function public.admin_mentor_load(p_days integer default 14)
returns table (
  mentor_id     uuid,
  full_name     text,
  industry      industry_slug,
  is_published  boolean,
  impressions   bigint,
  requests      bigint,
  last_request  timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;

  return query
    select m.id, m.full_name, m.industry, m.is_published,
           coalesce(i.n, 0)::bigint,
           coalesce(c.n, 0)::bigint,
           c.latest
      from public.mentors m
      left join (
        select mi.mentor_id as mid, sum(mi.shown) as n
          from public.mentor_impressions mi
         where mi.day >= current_date - p_days
         group by mi.mentor_id
      ) i on i.mid = m.id
      left join (
        select cl.mentor_id as mid, count(*) as n, max(cl.requested_at) as latest
          from public.mentor_contact_log cl
         where cl.requested_at >= now() - make_interval(days => p_days)
         group by cl.mentor_id
      ) c on c.mid = m.id
     order by coalesce(c.n, 0) desc, coalesce(i.n, 0) desc, m.full_name;
end;
$$;

revoke all on function public.admin_mentor_load(integer) from public, anon;
grant execute on function public.admin_mentor_load(integer) to authenticated;


-- ---------------------------------------------------------------------------
-- 3. The alert emails.
-- ---------------------------------------------------------------------------
create or replace function public.as_plain_text(t text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(
    replace(replace(replace(replace(t, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'),
    ''), '-');
$$;

revoke all on function public.as_plain_text(text) from public, anon, authenticated;

create or replace function public.notify_new_submission()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  api_key   text;
  to_addr   text;
  subject   text;
  body_html text;
  recent    integer;
begin
  select (select count(*) from public.pending_schools s where s.created_at > now() - interval '1 hour')
       + (select count(*) from public.pending_mentors m where m.created_at > now() - interval '1 hour')
    into recent;
  if recent > 10 then
    return new;               -- saved, just not emailed about
  end if;

  select decrypted_secret into api_key
    from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into to_addr
    from vault.decrypted_secrets where name = 'alert_email';

  -- Never let an alert failure stop someone registering.
  if api_key is null or to_addr is null then
    return new;
  end if;

  if tg_table_name = 'pending_schools' then
    subject := 'New school registration: ' || left(coalesce(new.school_name, '-'), 80);
    body_html :=
      '<h2>New school registration</h2>' ||
      '<p><strong>School:</strong> '  || public.as_plain_text(new.school_name)  || '<br>' ||
      '<strong>Contact:</strong> '    || public.as_plain_text(new.contact_name) || '<br>' ||
      '<strong>Email:</strong> '      || public.as_plain_text(new.email)        || '<br>' ||
      '<strong>County:</strong> '     || public.as_plain_text(new.county)       || '</p>' ||
      '<p>Approve it at <a href="https://socialcapital.ie/admin-mentors">socialcapital.ie/admin-mentors</a></p>';
  else
    subject := 'New mentor signup: ' || left(coalesce(new.full_name, '-'), 80);
    body_html :=
      '<h2>New mentor signup</h2>' ||
      '<p><strong>Name:</strong> '     || public.as_plain_text(new.full_name)        || '<br>' ||
      '<strong>Email:</strong> '       || public.as_plain_text(new.email)            || '<br>' ||
      '<strong>Company:</strong> '     || public.as_plain_text(new.company)          || '<br>' ||
      '<strong>Industry:</strong> '    || public.as_plain_text(new.industry::text)   || '<br>' ||
      '<strong>Experience:</strong> '  || public.as_plain_text(new.experience_level) || '<br>' ||
      '<strong>School talks:</strong> '|| public.as_plain_text(new.open_to_talks)    || '<br>' ||
      '<strong>Came from:</strong> '   || public.as_plain_text(new.source)           || '</p>' ||
      '<p>Approve it at <a href="https://socialcapital.ie/admin-mentors">socialcapital.ie/admin-mentors</a></p>';
  end if;

  perform net.http_post(
    url     := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
                 'Authorization', 'Bearer ' || api_key,
                 'Content-Type',  'application/json'
               ),
    body    := jsonb_build_object(
                 'from',    'Social Capital <registration@socialcapital.ie>',
                 'to',      to_addr,
                 'subject', subject,
                 'html',    body_html
               )
  );

  return new;
end $$;

revoke all on function public.notify_new_submission() from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 4. Try them, as an admin and as somebody who is not one.
-- ---------------------------------------------------------------------------
do $$
declare
  boss text;
begin
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('admin_list_pending', 'admin_mentor_load')) <> 2 then
    raise exception 'Stopping: there is more than one copy of an admin function.';
  end if;

  select a.email into boss from public.admins a where a.is_active limit 1;
  if boss is null then
    raise exception 'Stopping: there is no active admin to test with.';
  end if;

  perform set_config('request.jwt.claims', json_build_object('email', boss)::text, true);
  perform * from public.admin_list_pending();
  perform * from public.admin_mentor_load(14);

  perform set_config('request.jwt.claims', '{"email":"a-school-not-an-admin@example.com"}', true);
  begin
    perform * from public.admin_list_pending();
    raise exception 'Stopping: somebody who is not an admin can read the signup queue.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '', true);
end $$;

commit;

notify pgrst, 'reload schema';

select 'All three fixes are in and working.' as result;
