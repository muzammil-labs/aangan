-- 0018: pilot readiness. Opening balances are signed off by someone other than the person who imported them
-- (maker-checker, like expenses and offline payments), and each society records where it started from (its last few
-- months of collections and complaint fix times), so a pilot's results can be compared with day 0.

-- ---------------------------------------------------------------------------
-- Opening balances: a second person signs off
-- ---------------------------------------------------------------------------
-- NOT VALID: rows signed off before this rule existed stay as they are; every later sign-off is checked.
alter table public.opening_balances
  add constraint opening_balances_second_person
  check (signed_off_by is null or signed_off_by is distinct from imported_by) not valid;

-- Same signature as 0002, so the code already live keeps working. All-or-nothing, as before: if the caller imported
-- any balance still waiting, nothing is signed off.
create or replace function public.sign_off_opening_balances(p_society uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  n int;
begin
  if not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.opening_balances
              where society_id = p_society and signed_off_at is null and imported_by = v_uid) then
    raise exception 'same_person' using errcode = 'P0001';
  end if;
  update public.opening_balances
     set signed_off_by = v_uid, signed_off_at = now()
   where society_id = p_society and signed_off_at is null;
  get diagnostics n = row_count;
  return n;
end
$$;

revoke execute on function public.sign_off_opening_balances(uuid) from public, anon;
grant execute on function public.sign_off_opening_balances(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Where a society started from, typed in by the committee at onboarding
-- ---------------------------------------------------------------------------
create table public.society_baselines (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null unique references public.societies (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  invoices_raised int not null check (invoices_raised between 0 and 100000),
  paid_by_due_date int not null check (paid_by_due_date between 0 and 100000),
  complaints_raised int check (complaints_raised between 0 and 100000),
  median_days_to_fix numeric(5, 1) check (median_days_to_fix between 0 and 365),
  source text not null check (char_length(source) between 3 and 300),
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint society_baselines_period check (period_end > period_start and period_end - period_start <= 186),
  constraint society_baselines_paid check (paid_by_due_date <= invoices_raised)
);
create index society_baselines_recorded_by_idx on public.society_baselines (recorded_by);
create trigger society_baselines_updated_at before update on public.society_baselines for each row execute function app.set_updated_at();
create trigger society_baselines_audit after insert or update or delete on public.society_baselines for each row execute function app.audit_row();

alter table public.society_baselines enable row level security;

-- Only the people who manage billing see it; writes go through record_baseline() only.
create policy society_baselines_select on public.society_baselines for select to authenticated
  using (app.has_permission(society_id, 'billing.manage'));

grant select on public.society_baselines to authenticated;
grant all on public.society_baselines to service_role;

-- Records (or replaces) the society's starting point. One per society.
create function public.record_baseline(p_society uuid, p_start date, p_end date, p_invoices int, p_paid int,
                                       p_complaints int, p_median_days numeric, p_source text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.society_baselines (society_id, period_start, period_end, invoices_raised, paid_by_due_date,
                                        complaints_raised, median_days_to_fix, source, recorded_by)
  values (p_society, p_start, p_end, p_invoices, p_paid, p_complaints, p_median_days, trim(p_source), (select auth.uid()))
  on conflict (society_id) do update
    set period_start = excluded.period_start, period_end = excluded.period_end,
        invoices_raised = excluded.invoices_raised, paid_by_due_date = excluded.paid_by_due_date,
        complaints_raised = excluded.complaints_raised, median_days_to_fix = excluded.median_days_to_fix,
        source = excluded.source, recorded_by = excluded.recorded_by;
end
$$;

revoke execute on function public.record_baseline(uuid, date, date, int, int, int, numeric, text) from public, anon;
grant execute on function public.record_baseline(uuid, date, date, int, int, int, numeric, text) to authenticated, service_role;
