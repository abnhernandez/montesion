-- Réplica mínima desechable. Solo para tests/biometric/run.mjs.
create schema auth;
create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid);
create function auth.uid() returns uuid language sql as $$ select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid $$;
create table storage.objects(bucket_id text,name text);
create table public.biometric_credentials(id text primary key,user_id uuid not null references auth.users(id),
  public_key text,transports text[] default '{}',counter bigint,last_used_at timestamptz);
create table public.biometric_verified_sessions(user_id uuid not null references auth.users(id),
  session_id uuid primary key references auth.sessions(id),credential_id text not null references public.biometric_credentials(id),
  verified_at timestamptz,expires_at timestamptz);
create table public.biometric_security(user_id uuid primary key,failed_attempts int default 0,locked_until timestamptz,updated_at timestamptz);
create table public.biometric_password_recoveries(token_hash text);
create table public.biometric_enrollment_grants(session_id uuid,user_id uuid,expires_at timestamptz);
-- El runner configura el acceso de prueba de service_role tras verificar las políticas originales.
create policy fixture_read_security on public.biometric_security for select to service_role using(true);
create policy fixture_read_grants on public.biometric_enrollment_grants for select to service_role using(true);
create table public.biometric_challenges(user_id uuid,session_id uuid,purpose text,challenge text,expires_at timestamptz,
  primary key(user_id,session_id,purpose));
create policy fixture_challenges on public.biometric_challenges for all to service_role using(true) with check(true);
-- Doble del contrato ya instalado. Solo en la base desechable del runner.
create table public.biometric_operations(
  id uuid primary key,user_id uuid not null,session_id uuid not null,
  operation text not null check(operation in ('course.enroll','profile.confirm','attendance.confirm')),
  payload jsonb,nonce text,challenge text,state text default 'pending' check(state in ('pending','consumed','cancelled','failed')),
  created_at timestamptz default now(),expires_at timestamptz,used_at timestamptz,credential_id text,
  check(nonce ~ '^[A-Za-z0-9_-]{43}$' and challenge ~ '^[A-Za-z0-9_-]{43}$')
);
create unique index fixture_one_pending on public.biometric_operations(session_id) where state='pending';
create function public.biometric_operation_session_active(p_user_id uuid,p_session_id uuid)
returns boolean language sql security definer set search_path='' as $$ select exists(
  select from public.biometric_verified_sessions v join auth.sessions s on s.id=v.session_id and s.user_id=v.user_id
  where s.user_id=p_user_id and s.id=p_session_id and v.expires_at>clock_timestamp()
    and not exists(select from public.biometric_security where user_id=p_user_id and locked_until>clock_timestamp())) $$;
create function public.biometric_operation_start(p_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,p_payload jsonb,p_nonce text,p_challenge text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  -- Caso conservador. Ampliar solo el CHECK no amplía esta lista.
  if p_operation not in ('course.enroll','profile.confirm','attendance.confirm') then return false; end if;
  if current_setting('fixture.reject_start',true)='on' then return false; end if;
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));
  if not public.biometric_operation_session_active(p_user_id,p_session_id) or
    (select count(*) from biometric_operations where user_id=p_user_id and created_at>now()-interval '60 seconds')>=12 then return false; end if;
  update biometric_operations set state='cancelled' where session_id=p_session_id and state='pending';
  insert into biometric_operations(id,user_id,session_id,operation,payload,nonce,challenge,expires_at)
    values(p_id,p_user_id,p_session_id,p_operation,p_payload,p_nonce,p_challenge,now()+interval '90 seconds');
  return true;
end $$;
create function public.biometric_operation_discard(p_id uuid,p_user_id uuid,p_session_id uuid,p_failed boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  update biometric_operations set state=case when p_failed then 'failed' else 'cancelled' end,used_at=now()
    where id=p_id and session_id=p_session_id and user_id=p_user_id and state='pending' and expires_at>clock_timestamp();
  if not found then return '{"ok":false}'; end if;
  if p_failed then perform public.biometric_attempt(p_user_id,false); end if;
  return '{"ok":true}';
end $$;
create function public.biometric_operation_consume(p_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,
  p_challenge text,p_credential_id text,p_previous_counter bigint,p_new_counter bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare o public.biometric_operations;
begin
  select * into o from biometric_operations where id=p_id and user_id=p_user_id and session_id=p_session_id
    and operation=p_operation and challenge=p_challenge and state='pending' and expires_at>clock_timestamp() for update;
  if not found or not public.biometric_operation_session_active(p_user_id,p_session_id) then return '{"ok":false}'; end if;
  update biometric_credentials set counter=p_new_counter,last_used_at=now()
    where id=p_credential_id and user_id=p_user_id and counter=p_previous_counter
    and (p_new_counter>counter or (p_new_counter=0 and counter=0));
  if not found then return '{"ok":false}'; end if;
  update biometric_security set failed_attempts=0,locked_until=null where user_id=p_user_id;
  update biometric_operations set state='consumed',used_at=now(),credential_id=p_credential_id,payload=null where id=p_id;
  return jsonb_build_object('ok',true,'payload',o.payload);
end $$;
revoke execute on function public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)
  from public,anon,authenticated,service_role;
create table public.security_rate_limits(counter_key text);
create table public.profiles(id uuid primary key,role text,display_name text);
create table public.churches(id uuid primary key,slug text);
create table public.courses(id uuid primary key,title text,church_id uuid,status text,enrollment_mode text,updated_at timestamptz);
create table public.church_memberships(church_id uuid,user_id uuid,status text);
create table public.course_enrollments(id uuid primary key default gen_random_uuid(),course_id uuid,user_id uuid,status text
  check(status in ('active','completed','cancelled')),updated_at timestamptz default now(),unique(course_id,user_id));
create table public.course_modules(id uuid primary key,course_id uuid);
create table public.course_lessons(id uuid primary key,module_id uuid,status text,title text);
create table public.lesson_progress(user_id uuid,lesson_id uuid,completed_at timestamptz,updated_at timestamptz,unique(user_id,lesson_id));
create table public.velada_registros(id uuid primary key default gen_random_uuid(),evento_id uuid,folio text,nombres text,apellido_paterno text);
create table public.velada_eventos(id uuid primary key,titulo text,inicio timestamptz,inscripciones_abiertas boolean default true);
create table public.velada_salud(registro_id uuid);
create table public.velada_menores(registro_id uuid);
create table public.velada_contactos_emergencia(registro_id uuid);
create table public.velada_movimientos(registro_id uuid);
create table public.rutas_iglesia(id uuid,user_id uuid,origen_lat numeric,origen_lng numeric);
create table public.camp_registrations(id uuid primary key,ticket_id text,first_name text,last_name text,created_at timestamptz,
  status text,checked_in_at timestamptz,checked_in_by text,is_minor boolean,camp_role text,qr_payload text,birth_date date,age int,
  curp text,gender text,attendance_confirmation text,needs_transport boolean,interested_in_baptism boolean,church_name text,city text,
  has_allergies boolean,allergies_details text,email text,phone text,emergency_name text,emergency_phone text,emergency_relationship text,
  emergency_address text,guardian_name text,guardian_relationship text,guardian_curp text,guardian_phone text,guardian_email text,
  guardian_signature_data_url text,guardian_id_path text,terms_accepted boolean);
create function public.get_camp_ticket(p_ticket_id text) returns setof public.camp_registrations language sql as $$
  select * from public.camp_registrations where ticket_id=p_ticket_id $$;
create table public.asistencias_eventos(id uuid default gen_random_uuid(),evento_id text,token_hash text,unique(evento_id,token_hash),device_type text,device_brand text,device_model text,
  operating_system text,browser text,latitude double precision,longitude double precision,
  location_accuracy double precision,location_captured_at timestamptz);
create policy fixture_attendance on public.asistencias_eventos for all to service_role using(true) with check(true);
create table public.admin_users(user_id uuid primary key default gen_random_uuid(),nombre text,username text not null unique,
  activo boolean,estado_cuenta text,suspendido_hasta timestamptz,password_hash text,debe_cambiar_password boolean not null default false,avatar_url text,
  created_at timestamptz default now());
create function public.admin_login_throttle(p_identifier_hash text,p_action text) returns boolean language sql set search_path='' as $$ select true $$;
create function public.biometric_profile(p_user uuid,p_session uuid) returns jsonb language sql security definer set search_path='' as $$ select null::jsonb $$;
create table public.admin_sessions(id uuid primary key default gen_random_uuid(),admin_user_id uuid references admin_users(user_id),created_at timestamptz default now(), token_hash text unique not null,expires_at timestamptz,revoked_at timestamptz);
create table public.admin_areas(id uuid primary key default gen_random_uuid(),codigo text,nombre text,propietario_user_id uuid,activo boolean default true,es_general boolean default false);
create table public.admin_area_members(user_id uuid);
create table public.admin_ownership_transfers(id uuid primary key default gen_random_uuid(),area_id uuid,nuevo_user_id uuid,
  anterior_user_id uuid,solicitado_por uuid,created_at timestamptz default now(),estado text default 'pendiente');
create table public.admin_login_attempts(id uuid);
create table public.admin_audit_logs(id bigserial,created_at timestamptz default now(),actor_user_id uuid,target_user_id uuid,area_id uuid,actor_username_snapshot text,accion text,detalles jsonb);
create table public.eventos(id uuid primary key default gen_random_uuid(),titulo text,descripcion text,lugar text,
  fecha_inicio timestamptz,fecha_fin timestamptz,imagen_url text,estado text);
create table public.oradores_invitados(id uuid primary key default gen_random_uuid(),nombre text,descripcion text,activo boolean,orden int,evento_id uuid);
create table public.resenas(id uuid primary key default gen_random_uuid(),autor text,comentario text,calificacion int,
  fecha_publicacion timestamptz,fuente text,url_fuente text,avatar_url text,visible boolean,orden int,fecha_relativa text);

-- Dobles de las RPC que no están versionadas en el repositorio.
create function public.biometric_finalize_authentication(p_user_id uuid,p_session_id uuid,p_credential_id text,
  p_previous_counter bigint,p_new_counter bigint) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  update public.biometric_credentials set counter=p_new_counter where id=p_credential_id
    and user_id=p_user_id and counter=p_previous_counter and p_new_counter>counter;
  if not found then raise exception 'Invalid test signature counter'; end if;
  insert into public.biometric_verified_sessions values(p_user_id,p_session_id,p_credential_id,now(),now()+interval '1 hour')
    on conflict(session_id) do update set verified_at=now();
  return '{"locked":false,"attempts":0}';
end $$;
create function public.biometric_attempt(p_user_id uuid,p_success boolean) returns jsonb language plpgsql as $$
begin
  update public.biometric_security set failed_attempts=failed_attempts+1,
    locked_until=case when failed_attempts>=2 then clock_timestamp()+interval '60 seconds' end where user_id=p_user_id;
  return '{}';
end $$;
create function public.biometric_session_is_verified() returns boolean language sql security definer set search_path='' as $$
  select public.biometric_operation_session_active(auth.uid(),(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid)
$$;
create function public.velada_crear_registro(p jsonb) returns jsonb language plpgsql as $$
begin
  insert into public.velada_registros(evento_id,folio,nombres,apellido_paterno)
    values((p->>'evento_id')::uuid,'local-'||(p->>'nombres'),'Ana','López');
  return jsonb_build_object('folio','local-'||(p->>'nombres'));
end $$;
create function public.enroll_in_course(p_course_id uuid) returns void language sql security definer as $$
  insert into public.course_enrollments(user_id,course_id,status) values(auth.uid(),p_course_id,'active')
  on conflict(course_id,user_id) do update set status='active',updated_at=now();
$$;
create function public.permanece_complete_lesson(p_lesson_id uuid) returns boolean language sql as $$ select true $$;
create function public.admin_aceptar_transferencia(p_transfer_id uuid,p_aceptante_user_id uuid)
returns void language sql set search_path='' as $$ update public.admin_ownership_transfers set estado='aceptada' where id=p_transfer_id and nuevo_user_id=p_aceptante_user_id $$;
create function public.admin_gestionar_cuenta(p_actor uuid,p_target uuid,p_operacion text,p_hash text,p_hasta timestamptz,p_motivo text)
returns void language sql set search_path='' as $$ update public.admin_users set password_hash=p_hash where user_id=p_target and p_operacion='restablecer' $$;
-- Privilegios iniciales observados en el catálogo.
revoke execute on function public.biometric_profile(uuid,uuid) from public,anon;
grant execute on function public.biometric_profile(uuid,uuid) to authenticated,service_role;
revoke execute on function public.biometric_operation_start, public.biometric_operation_discard,
  public.biometric_operation_session_active, public.admin_aceptar_transferencia,
  public.admin_login_throttle, public.admin_gestionar_cuenta from public,anon,authenticated;
grant execute on function public.biometric_operation_start, public.biometric_operation_discard,
  public.biometric_operation_session_active, public.admin_aceptar_transferencia,
  public.admin_login_throttle, public.admin_gestionar_cuenta to service_role;
create policy fixture_areas on public.admin_areas for select to service_role using(true);
create policy fixture_audit on public.admin_audit_logs for select to service_role using(true);
create policy fixture_transfers on public.admin_ownership_transfers for select to service_role using(true);
grant all on all tables in schema public to anon, authenticated, service_role;
grant update(status) on public.course_enrollments to authenticated;
