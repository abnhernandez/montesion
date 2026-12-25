-- Ejecutar el archivo completo en SQL Editor. Una consulta de solo lectura.
-- No invoca las RPC ni muestra código fuente, datos de cuentas o resúmenes privados.
-- Las coincidencias de texto son pistas para la revisión de la lógica, no pruebas de autorización.
with
inicio as (
  select prosrc as cuerpo from pg_catalog.pg_proc
  where oid=to_regprocedure('public.biometric_operation_start(uuid,uuid,uuid,text,jsonb,text,text)')
),
tipos(tipo) as (values
  ('profile.confirm'), ('profile.update'), ('course.enroll'), ('course.cancel'),
  ('lesson.complete'), ('attendance.read'), ('camp.ticket'), ('camp.checkin'),
  ('velada.cancel'), ('camp.cancel'), ('velada.register'), ('camp.register'), ('route.save')
),
-- Mismos criterios de selección que el primer archivo de migración.
regla as (
  select pg_get_expr(c.conbin,c.conrelid) as expresion
  from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a
    on a.attrelid=c.conrelid and a.attname='operation'
  where c.conrelid='public.biometric_operations'::regclass and c.contype='c'
    and c.conkey=array[a.attnum] and pg_get_expr(c.conbin,c.conrelid) like '%course.enroll%'
    and pg_get_expr(c.conbin,c.conrelid) like '%profile.confirm%'
    and pg_get_expr(c.conbin,c.conrelid) like '%attendance.confirm%'
),
tablas as (
  select c.oid,c.relname,c.relrowsecurity,c.relforcerowsecurity
  from pg_catalog.pg_class c where c.relnamespace='public'::regnamespace
  and c.relname in ('admin_users','admin_sessions','biometric_credentials','biometric_verified_sessions')
),
funciones as (
  select p.* from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace
    and p.prokind='f' and p.proname in ('biometric_operation_start','biometric_operation_consume',
      'biometric_operation_discard','biometric_operation_session_active','biometric_session_is_verified',
      'biometric_profile','biometric_member_profile','biometric_business_start','admin_session_state',
      'admin_login_throttle','admin_gestionar_cuenta','admin_aceptar_transferencia')
),
informe(control,resultado) as (
  select '01 · Cuentas',format('total=%s, activas=%s, bcrypt=%s, cambio pendiente=%s, colisiones normalizadas=%s',
    count(*),count(*) filter(where activo and estado_cuenta='activo'),
    count(*) filter(where password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$'),
    count(*) filter(where debe_cambiar_password),count(*)-count(distinct lower(trim(username))))
  from public.admin_users
  union all
  select '02 · Titulares activos de general', count(*)::text
  from public.admin_areas g join public.admin_users b on g.propietario_user_id=b.user_id
  where g.codigo='general' and g.activo and b.activo and b.estado_cuenta='activo'
  union all
  select '03 · Username',format('obligatorio=%s, índice único simple=%s',
    a.attnotnull,exists(select from pg_catalog.pg_index i where i.indrelid=a.attrelid and i.indisvalid
      and i.indisunique and i.indnkeyatts=1 and i.indkey[0]=a.attnum and i.indpred is null))
  from pg_catalog.pg_attribute a where a.attrelid='public.admin_users'::regclass and a.attname='username'
  union all
  select '04 · Columnas previas del borrador',coalesce(string_agg(table_name||'.'||column_name,', ' order by table_name,column_name),'ninguna')
  from information_schema.columns where table_schema='public' and (table_name,column_name) in
    (('admin_users','email'),('admin_sessions','biometric_session_id'),('camp_registrations','biometric_owner_id'),
     ('camp_registrations','cancelled_at'),('camp_registrations','event_start'),
     ('velada_registros','biometric_owner_id'),('velada_registros','cancelled_at'))
  union all
  select '05 · CHECK de operation que busca la migración (se espera 1)',count(*)::text from regla
  union all
  select '06 · Tipos actuales fuera del nuevo CHECK (filas)',count(*)::text
  from public.biometric_operations o where o.operation<>'attendance.confirm'
    and not exists(select from tipos t where t.tipo=o.operation)
  union all
  select '07 · start contiene indicios de lista en p_operation',
    coalesce((select (cuerpo ~* '\mp_operation\M[[:space:]]*(not[[:space:]]+)?(in[[:space:]]*\(|(=|<>|!=)[[:space:]]*(any|all)[[:space:]]*\()')::text
      from inicio),'función ausente')
  union all
  select '08 · Tipos de la app que aparecen literalmente en start',
    coalesce(string_agg(tipo,', ' order by tipo),'ninguno')
  from tipos where position(quote_literal(tipo) in (select cuerpo from inicio))>0
  union all
  select '09 · Tipos de la app sin mención literal en start',
    coalesce(string_agg(tipo,', ' order by tipo),'ninguno')
  from tipos where position(quote_literal(tipo) in (select cuerpo from inicio))=0
  union all
  select '10 · CHECK de auditoría sobre accion',count(*)::text
  from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a
    on a.attrelid=c.conrelid and a.attnum=any(c.conkey)
  where c.conrelid='public.admin_audit_logs'::regclass and c.contype='c' and a.attname='accion'
  union all
  select '11 · RLS '||t.relname,format('activo=%s, forzado=%s, restrictivas=%s, permisivas=%s, monte_bio=%s',
    t.relrowsecurity,t.relforcerowsecurity,count(*) filter(where not p.polpermissive),
    count(*) filter(where p.polpermissive),count(*) filter(where p.polname like 'monte\_bio\_%'))
  from tablas t left join pg_catalog.pg_policy p on p.polrelid=t.oid
  group by t.oid,t.relname,t.relrowsecurity,t.relforcerowsecurity
  union all
  select '12 · FK '||t.relname,coalesce(string_agg(a.attname||' → '||n.nspname||'.'||dest.relname||'.'||b.attname,', ' order by a.attname),'ninguna')
  from tablas t left join pg_catalog.pg_constraint c on c.conrelid=t.oid and c.contype='f'
  left join pg_catalog.pg_class dest on dest.oid=c.confrelid
  left join pg_catalog.pg_namespace n on n.oid=dest.relnamespace
  left join lateral unnest(c.conkey,c.confkey) k(origen,objetivo) on true
  left join pg_catalog.pg_attribute a on a.attrelid=t.oid and a.attnum=k.origen
  left join pg_catalog.pg_attribute b on b.attrelid=dest.oid and b.attnum=k.objetivo
  group by t.relname
  union all
  select '13 · '||p.proname,format('definer=%s, search_path fijado=%s, rol actual es dueño=%s, execute anon/auth/servicio=%s/%s/%s',
    p.prosecdef,exists(select from unnest(p.proconfig) cfg where cfg like 'search_path=%'),
    p.proowner=current_user::regrole,has_function_privilege('anon',p.oid,'EXECUTE'),
    has_function_privilege('authenticated',p.oid,'EXECUTE'),has_function_privilege('service_role',p.oid,'EXECUTE'))
  from funciones p
  union all
  select '14 · Rol actual con SELECT y UPDATE para bloqueo en Auth',format('users=%s, sessions=%s',
    has_table_privilege(current_user,'auth.users','SELECT') and has_table_privilege(current_user,'auth.users','UPDATE'),
    has_table_privilege(current_user,'auth.sessions','SELECT') and has_table_privilege(current_user,'auth.sessions','UPDATE'))
)
select control,resultado from informe order by control,resultado;
