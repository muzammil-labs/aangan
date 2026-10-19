-- 0006: polls. One vote per flat, secret ballot (nobody can see who voted, only which flats have), closes at a set time.
-- Posting needs notices.manage (same as notices). Votes go through cast_vote; results through poll_results.

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  question text not null check (char_length(question) between 5 and 200),
  details text check (char_length(details) <= 1000),
  options text[] not null check (array_length(options, 1) between 2 and 8),
  closes_at timestamptz not null,
  closed_at timestamptz,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index polls_society_idx on public.polls (society_id, created_at desc);
create index polls_created_by_idx on public.polls (created_by);

create table public.poll_votes (
  poll_id uuid not null references public.polls (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete restrict,
  society_id uuid not null references public.societies (id) on delete cascade,
  option_index smallint not null check (option_index >= 0),
  voted_by uuid not null references public.profiles (id),
  voted_at timestamptz not null default now(),
  primary key (poll_id, unit_id)
);
create index poll_votes_unit_idx on public.poll_votes (unit_id);
create index poll_votes_society_idx on public.poll_votes (society_id);
create index poll_votes_voted_by_idx on public.poll_votes (voted_by);

-- A new poll lands in every other active member's inbox.
create function app.poll_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link)
  select distinct new.society_id, m.profile_id, 'poll', 'New poll: ' || left(new.question, 150), 'Cast your flat''s vote before it closes.', '/polls#' || new.id
  from public.memberships m
  where m.society_id = new.society_id and m.status = 'active' and m.profile_id <> new.created_by;
  return new;
end
$$;
create trigger polls_after_insert after insert on public.polls for each row execute function app.poll_after_insert();

-- Cast a flat's vote. The caller must be an active member of that flat; a flat votes once and can't change it.
create function public.cast_vote(p_poll uuid, p_unit uuid, p_option int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare p public.polls%rowtype;
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or not app.is_member(p.society_id) or p_unit not in (select app.my_units(p.society_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p.closed_at is not null or p.closes_at <= now() then raise exception 'poll_closed' using errcode = 'P0001'; end if;
  if p_option is null or p_option < 0 or p_option >= array_length(p.options, 1) then raise exception 'bad_option' using errcode = 'P0001'; end if;

  insert into public.poll_votes (poll_id, unit_id, society_id, option_index, voted_by)
  values (p.id, p_unit, p.society_id, p_option, (select auth.uid()))
  on conflict (poll_id, unit_id) do nothing;
  if not found then raise exception 'already_voted' using errcode = 'P0001'; end if;
end
$$;

-- Counts per option. Hidden from a member until their flat has voted or the poll is over, so the first
-- voters don't sway the rest. Committee (notices.manage) can always see the running count.
create function public.poll_results(p_poll uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.polls%rowtype;
  v_closed boolean;
  v_voted boolean;
  v_show boolean;
  v_counts jsonb;
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or not app.is_member(p.society_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_closed := p.closed_at is not null or p.closes_at <= now();
  v_voted := exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.unit_id in (select app.my_units(p.society_id)));
  v_show := v_closed or v_voted or app.has_permission(p.society_id, 'notices.manage');
  if v_show then
    select coalesce(jsonb_agg(coalesce(c.n, 0) order by o.i), '[]'::jsonb) into v_counts
    from generate_series(0, array_length(p.options, 1) - 1) as o(i)
    left join (select option_index, count(*) as n from public.poll_votes where poll_id = p.id group by option_index) c on c.option_index = o.i;
  end if;
  return jsonb_build_object(
    'closed', v_closed,
    'voted', v_voted,
    'flats_total', (select count(*) from public.units u where u.society_id = p.society_id),
    'flats_voted', (select count(*) from public.poll_votes v where v.poll_id = p.id),
    'counts', v_counts
  );
end
$$;

-- Ends a poll now. Needs notices.manage.
create function public.close_poll(p_poll uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare p public.polls%rowtype;
begin
  select * into p from public.polls where id = p_poll for update;
  if p.id is null or not app.has_permission(p.society_id, 'notices.manage') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p.closed_at is null and p.closes_at > now() then update public.polls set closed_at = now() where id = p.id; end if;
end
$$;

alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;

create policy polls_select on public.polls for select to authenticated
  using (app.is_member(society_id) or app.has_permission(society_id, 'notices.manage'));
create policy polls_insert on public.polls for insert to authenticated
  with check (app.has_permission(society_id, 'notices.manage') and created_by = (select auth.uid()) and closes_at > now() and closed_at is null);
-- No update/delete policies: polls end through close_poll.

-- A member sees only their own flats' votes, which is just "has my flat voted"; nobody sees anyone else's choice.
create policy poll_votes_select on public.poll_votes for select to authenticated
  using (unit_id in (select app.my_units(society_id)));

grant select, insert on public.polls to authenticated;
grant select on public.poll_votes to authenticated;
grant all on public.polls, public.poll_votes to service_role;

revoke execute on function public.cast_vote(uuid, uuid, int), public.poll_results(uuid), public.close_poll(uuid) from public, anon;
grant execute on function public.cast_vote(uuid, uuid, int), public.poll_results(uuid), public.close_poll(uuid) to authenticated, service_role;
