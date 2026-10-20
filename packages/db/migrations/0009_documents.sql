-- 0009: society documents (bylaws, AGM minutes, audit reports). Committee (notices.manage) uploads; every member reads.
-- Files live in a private bucket with no policies: only the server touches them, and hands members a short-lived link
-- after an RLS-checked lookup of this table.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 120),
  category text not null check (category in ('bylaws', 'minutes', 'audit', 'finance', 'notice', 'other')),
  path text not null unique,
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png')),
  bytes integer not null check (bytes > 0 and bytes <= 10485760),
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index documents_society_idx on public.documents (society_id, created_at desc) where deleted_at is null;
create index documents_uploaded_by_idx on public.documents (uploaded_by);
create trigger documents_audit after insert or update on public.documents for each row execute function app.audit_row();

alter table public.documents enable row level security;

create policy documents_select on public.documents for select to authenticated
  using ((deleted_at is null and app.is_member(society_id)) or app.has_permission(society_id, 'notices.manage'));
create policy documents_insert on public.documents for insert to authenticated
  with check (app.has_permission(society_id, 'notices.manage') and uploaded_by = (select auth.uid()) and deleted_at is null);
create policy documents_update on public.documents for update to authenticated
  using (app.has_permission(society_id, 'notices.manage'))
  with check (app.has_permission(society_id, 'notices.manage'));
-- Removal is a soft delete (deleted_at); there is no delete policy.

grant select, insert, update on public.documents to authenticated;
grant all on public.documents to service_role;

-- Private bucket (Supabase only; skipped where the storage schema doesn't exist, e.g. tests).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('society-documents', 'society-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;
  end if;
end
$$;
