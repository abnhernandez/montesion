begin;
-- Solo objetos de Monte Sion que integran este protocolo. Mantener las consultas
-- públicas, las RPC de lectura y las políticas de otros módulos.
do $$
declare t text; col record; f regprocedure;
begin
  foreach t in array array[
    'biometric_credentials','biometric_security','biometric_verified_sessions','biometric_enrollment_grants',
    'biometric_challenges','biometric_password_recoveries','biometric_operations','security_rate_limits','profiles',
    'churches','church_memberships','course_enrollments','lesson_progress','courses','course_modules','course_lessons',
    'velada_registros','velada_salud','velada_menores','velada_contactos_emergencia','velada_movimientos','velada_eventos',
    'camp_registrations','asistencias_eventos','rutas_iglesia','eventos','oradores_invitados','resenas',
    'admin_users','admin_sessions','admin_areas','admin_area_members','admin_ownership_transfers',
    'admin_audit_logs','admin_login_attempts'
  ] loop
    execute format('revoke insert,update,delete,truncate,trigger on public.%I from public,anon,authenticated',t);
    for col in select column_name,privilege_type from information_schema.column_privileges
      where table_schema='public' and table_name=t and grantee in ('anon','authenticated','PUBLIC')
        and privilege_type in ('INSERT','UPDATE')
    loop
      execute format('revoke %s (%I) on public.%I from public,anon,authenticated',col.privilege_type,col.column_name,t);
    end loop;
    if t like 'admin\_%' or t like 'biometric\_%' or t in
      ('security_rate_limits','camp_registrations','asistencias_eventos','velada_registros','velada_salud','velada_menores',
       'velada_contactos_emergencia','velada_movimientos','rutas_iglesia') then
      execute format('revoke select on public.%I from public,anon,authenticated',t);
      for col in select column_name from information_schema.column_privileges
        where table_schema='public' and table_name=t and grantee in ('anon','authenticated','PUBLIC')
          and privilege_type='SELECT'
      loop
        execute format('revoke select (%I) on public.%I from public,anon,authenticated',col.column_name,t);
      end loop;
      execute format('alter table public.%I enable row level security',t);
    end if;
  end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in (
    'biometric_attempt','biometric_finalize_authentication','biometric_finalize_registration',
    'biometric_finalize_password_recovery','biometric_recovery_reserve_email','biometric_recovery_start',
    'biometric_operation_start','biometric_operation_discard',
    'admin_login_throttle','increment_security_counter',
    'permanece_complete_lesson')
  loop
    execute format('revoke execute on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $$;
-- También proteger sobrecargas sin otorgar al cliente administrativo acceso a consume.
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('biometric_operation_consume','velada_crear_registro','enroll_in_course','admin_gestionar_cuenta','admin_aceptar_transferencia')
  loop
    execute format('revoke execute on function %s from public,anon,authenticated,service_role',f);
    if has_function_privilege('service_role',f,'execute') or has_function_privilege('anon',f,'execute')
        or has_function_privilege('authenticated',f,'execute') then raise exception 'EXECUTE heredado sobre %',f; end if;
  end loop;
end $$;
revoke execute on function public.biometric_operation_session_active(uuid,uuid) from public,anon,authenticated;
-- Preservar la comprobación de sesión que ya usa Supabase Auth.
grant execute on function public.biometric_session_is_verified() to authenticated;
-- El servidor solo escribe mediante las RPC con tipos fijos. Conservar el alta
-- pública de asistencia a Cielos Abiertos y las funciones de sesión existentes.
revoke insert,update,delete,truncate on public.camp_registrations,public.rutas_iglesia,
  public.course_enrollments,public.lesson_progress,public.velada_registros,public.profiles,
  public.eventos,public.oradores_invitados,public.resenas,public.admin_users,public.admin_areas,
  public.admin_ownership_transfers,public.biometric_operations from service_role;
alter table public.camp_registrations enable row level security;
revoke all on function public.get_camp_ticket(text) from public,anon,authenticated,service_role;
create policy bio_tx_no_direct_files_insert on storage.objects as restrictive for insert to anon, authenticated
  with check (not (bucket_id='camp-documents' or (bucket_id='media' and name like 'admin-avatars/%')));
create policy bio_tx_no_direct_files_update on storage.objects as restrictive for update to anon, authenticated
  using (not (bucket_id='camp-documents' or (bucket_id='media' and name like 'admin-avatars/%')))
  with check (not (bucket_id='camp-documents' or (bucket_id='media' and name like 'admin-avatars/%')));
create policy bio_tx_no_direct_files_delete on storage.objects as restrictive for delete to anon, authenticated
  using (not (bucket_id='camp-documents' or (bucket_id='media' and name like 'admin-avatars/%')));

-- Denegar la emisión si algún rol heredado deja abierto el protocolo
-- administrativo. El perfil histórico tampoco acepta invocaciones del cliente.
do $$
declare r text; f regprocedure; t regclass;
begin
  foreach r in array array['anon','authenticated'] loop
    if has_schema_privilege(r,'bio_tx','USAGE') then raise exception 'Esquema privado accesible por %',r; end if;
    for f in select p.oid::regprocedure from pg_proc p
      where p.pronamespace='public'::regnamespace and (p.proname in
        ('admin_open_session','admin_session_state','admin_close_session','admin_start_proof',
         'admin_pending_proof','admin_finish_proof','admin_discard_proof','admin_review',
         'admin_login_throttle','biometric_profile','biometric_member_profile',
         'biometric_business_review','biometric_business_start','biometric_business_pending'))
    loop
      if has_function_privilege(r,f,'EXECUTE') then raise exception 'Revisar permisos de % sobre %',r,f; end if;
    end loop;
    foreach t in array array['public.admin_users'::regclass,'public.admin_sessions'::regclass,
      'public.biometric_credentials'::regclass,'public.biometric_verified_sessions'::regclass] loop
      if has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE')
         or has_table_privilege(r,t,'DELETE,TRUNCATE') or not (select relrowsecurity from pg_class where oid=t)
      then raise exception 'Revisar acceso directo de % sobre %',r,t; end if;
    end loop;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
