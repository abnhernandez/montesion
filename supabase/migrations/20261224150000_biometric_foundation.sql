begin;
-- Incremental. Requiere las cuatro RPC y la tabla de operaciones ya instaladas.
do $$
declare check_name name; candidates int;
begin
  if to_regprocedure('public.biometric_operation_session_active(uuid,uuid)') is null
     or to_regprocedure('public.biometric_operation_start(uuid,uuid,uuid,text,jsonb,text,text)') is null
     or to_regprocedure('public.biometric_operation_discard(uuid,uuid,uuid,boolean)') is null
     or to_regprocedure('public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)') is null
  then raise exception 'Falta el contrato de operaciones biométricas existente'; end if;
  -- Solo se sustituye la lista de tipos. Conservar las comprobaciones de estado,
  -- contenido, nonce, caducidad y todos los registros.
  select count(*),min(c.conname::text) into candidates,check_name
    from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attname='operation'
    where c.conrelid='public.biometric_operations'::regclass and c.contype='c'
      and c.conkey=array[a.attnum] and pg_get_expr(c.conbin,c.conrelid) like '%course.enroll%'
      and pg_get_expr(c.conbin,c.conrelid) like '%profile.confirm%'
      and pg_get_expr(c.conbin,c.conrelid) like '%attendance.confirm%';
  if candidates<>1 then raise exception 'Revisar el CHECK de biometric_operations.operation antes de ampliar sus tipos'; end if;
  execute format('alter table public.biometric_operations drop constraint %I',check_name);
end $$;
alter table public.biometric_operations add constraint biometric_operations_business_kinds
  check(operation in (
    'profile.confirm','profile.update','course.enroll','course.cancel','lesson.complete','attendance.confirm','attendance.read','camp.ticket','camp.checkin','velada.cancel','camp.cancel',
    'velada.register','camp.register','route.save'
  ));

revoke execute on function public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)
  from public,anon,authenticated,service_role;
do $$ begin
  if has_function_privilege('service_role','public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)','EXECUTE')
    or not has_function_privilege(current_user,'public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)','EXECUTE')
  then raise exception 'Se requiere el propietario de consume y un service_role sin EXECUTE'; end if;
end $$;
create schema bio_tx;
revoke all on schema bio_tx from public, anon, authenticated, service_role;

-- No inferir relaciones entre dos espacios de cuentas distintos.
create table bio_tx.links (
  admin_id uuid primary key references public.admin_users(user_id),
  user_id uuid unique not null references auth.users(id),
  approved_by uuid not null references public.admin_users(user_id),
  approved_at timestamptz not null default clock_timestamp()
);
alter table public.camp_registrations add column biometric_owner_id uuid,
  add column cancelled_at timestamptz, add column event_start timestamptz;
alter table public.velada_registros add column biometric_owner_id uuid,
  add column cancelled_at timestamptz;

-- profiles.role tiene un valor predeterminado privilegiado. No crear perfiles
-- de personal al confirmar los datos de una cuenta común.
create table bio_tx.personal (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null, confirmed_email text, confirmed_at timestamptz
);
alter table bio_tx.links enable row level security;
alter table bio_tx.personal enable row level security;

-- Los adjuntos no se vuelven a enviar al finalizar. El fichero privado sólo se
-- recupera una vez, tras verificar la firma en el servidor.
create table bio_tx.attachments (
  operation_id uuid primary key references public.biometric_operations(id) on delete cascade,
  bytes bytea not null check(octet_length(bytes) between 1 and 5242880),
  expires_at timestamptz not null
);
alter table bio_tx.attachments enable row level security;
revoke all on all tables in schema bio_tx from public, anon, authenticated, service_role;

create function bio_tx.forget_attachment() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from bio_tx.attachments where operation_id=old.id;
  return null;
end $$;
create trigger bio_tx_forget_attachment after update of state on public.biometric_operations
  for each row when (old.operation='camp.register' and new.state<>'pending')
  execute function bio_tx.forget_attachment();
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('monte-sion-attachment-cleanup','* * * * *','delete from bio_tx.attachments where expires_at<=clock_timestamp()');
  end if;
end $$;

-- El perfil histórico tiene otra identidad. Preservarlo sin sobrescribirlo.
create function public.biometric_member_profile(p_user uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  select jsonb_build_object('name',coalesce(p.display_name,nullif(u.raw_user_meta_data->>'full_name',''),
      nullif(u.raw_user_meta_data->>'name',''),split_part(u.email,'@',1)),
    'confirmed',coalesce(p.confirmed_email=u.email and p.confirmed_at is not null,false),
    'registrations',coalesce((select jsonb_agg(x) from (
      select 'velada' as kind,r.id,r.folio as reference,e.titulo as title from public.velada_registros r
        join public.velada_eventos e on r.evento_id=e.id
        where r.biometric_owner_id=u.id and r.cancelled_at is null and e.inicio>clock_timestamp()
      union all
      select 'camp',c.id,c.ticket_id,'Campamento Monte Sion' from public.camp_registrations c
        where c.biometric_owner_id=u.id and c.cancelled_at is null and c.checked_in_at is null
          and c.event_start>clock_timestamp()
    ) x),'[]'::jsonb))
    into result from auth.users u join auth.sessions s on s.user_id=u.id
    join public.biometric_verified_sessions v on v.session_id=s.id and v.user_id=u.id
    join public.biometric_credentials c on c.id=v.credential_id and c.user_id=u.id
    left join bio_tx.personal p on p.user_id=u.id
    where u.id=p_user and s.id=p_session and v.expires_at>clock_timestamp()
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
      and public.biometric_operation_session_active(p_user,p_session) is true;
  return result;
end $$;
revoke all on function public.biometric_member_profile(uuid,uuid) from public,anon,authenticated;
grant execute on function public.biometric_member_profile(uuid,uuid) to service_role;

-- Solo los INSERT de la RPC de inscripción verificada heredan el vínculo. Nunca
-- adjudicar folios antiguos por correo, teléfono ni datos enviados en el formulario.
create function bio_tx.attach_velada() returns trigger language plpgsql set search_path='' as $$
begin
  new.biometric_owner_id := nullif(current_setting('bio_tx.owner_id',true),'')::uuid;
  return new;
end $$;
create trigger bio_tx_velada_owner before insert on public.velada_registros
  for each row execute function bio_tx.attach_velada();
revoke all on all functions in schema bio_tx from public,anon,authenticated,service_role;
commit;
