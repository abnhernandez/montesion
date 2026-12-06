create extension if not exists pgcrypto;

create table if not exists public.camp_registrations (
  id uuid primary key default gen_random_uuid(),
  ticket_id text not null unique,
  qr_payload text not null,
  status text not null default 'registered'
    check (status in ('registered', 'checked_in')),
  checked_in_at timestamptz,
  checked_in_by text,
  created_at timestamptz not null default now(),
  first_name text not null,
  last_name text not null,
  birth_date date not null,
  age integer not null default 0,
  is_minor boolean not null default false,
  curp text not null default '',
  gender text not null default 'H',
  attendance_confirmation text not null
    check (attendance_confirmation in ('yes', 'no', 'maybe')),
  needs_transport boolean not null default false,
  interested_in_baptism boolean not null default false,
  church_name text not null,
  city text not null default 'No especificada',
  camp_role text not null
    check (camp_role in ('participant', 'leader', 'server', 'guest')),
  has_allergies boolean not null default false,
  allergies_details text not null default '',
  email text not null,
  phone text not null,
  emergency_name text not null,
  emergency_phone text not null,
  emergency_relationship text not null,
  emergency_address text not null,
  guardian_name text not null default '',
  guardian_relationship text not null default '',
  guardian_curp text not null default '',
  guardian_phone text not null default '',
  guardian_email text not null default '',
  guardian_signature_data_url text not null default '',
  guardian_id_path text,
  terms_accepted boolean not null default false
);

alter table public.camp_registrations enable row level security;
revoke all on public.camp_registrations from anon, authenticated;
grant insert on public.camp_registrations to anon, authenticated;
grant select, update on public.camp_registrations to authenticated;

drop policy if exists "camp_registration_public_insert"
  on public.camp_registrations;
create policy "camp_registration_public_insert"
  on public.camp_registrations
  for insert
  to anon, authenticated
  with check (
    status = 'registered'
    and checked_in_at is null
    and checked_in_by is null
    and terms_accepted
    and (
      not is_minor
      or (
        guardian_name <> ''
        and guardian_relationship <> ''
        and guardian_phone <> ''
        and guardian_email <> ''
        and guardian_signature_data_url <> ''
        and guardian_id_path is not null
      )
    )
  );

drop policy if exists "camp_registration_admin_select"
  on public.camp_registrations;
create policy "camp_registration_admin_select"
  on public.camp_registrations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'admin'
    )
  );

drop policy if exists "camp_registration_admin_update"
  on public.camp_registrations;
create policy "camp_registration_admin_update"
  on public.camp_registrations
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'admin'
    )
  );

create or replace function public.get_camp_ticket(p_ticket_id text)
returns table (
  ticket_id text,
  first_name text,
  last_name text,
  checked_in_at timestamptz,
  is_minor boolean,
  camp_role text,
  created_at timestamptz
)
language sql
security definer
set search_path = ''
as $function$
  select
    r.ticket_id,
    r.first_name,
    r.last_name,
    r.checked_in_at,
    r.is_minor,
    r.camp_role,
    r.created_at
  from public.camp_registrations as r
  where r.ticket_id = pg_catalog.upper(p_ticket_id)
  limit 1;
$function$;

revoke all on function public.get_camp_ticket(text) from public;
grant execute on function public.get_camp_ticket(text) to anon, authenticated;
notify pgrst, 'reload schema';

insert into storage.buckets (id, name, public)
values ('camp-documents', 'camp-documents', false)
on conflict (id) do update set public = false;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf'
    ]
where id = 'camp-documents';

drop policy if exists "camp_guardian_document_public_insert"
  on storage.objects;
create policy "camp_guardian_document_public_insert"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'camp-documents'
    and (storage.foldername(name))[1] = 'campamento-monte-sion-2026'
    and (storage.foldername(name))[2] = 'guardian-ids'
  );
