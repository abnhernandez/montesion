-- Revisión local en SQL Editor con el propietario de la BD. No pegar las
-- definiciones obtenidas en canales públicos. No se consulta información personal.
begin read only;

select current_database() as base,
  to_regnamespace('bio_tx') is not null as bio_tx_instalado,
  exists(select 1 from pg_extension where extname='pg_cron') as cron,
  has_table_privilege(current_user,'auth.sessions','SELECT') and has_table_privilege(current_user,'auth.sessions','UPDATE') as acceso_sesiones,
  has_table_privilege(current_user,'auth.users','SELECT') and has_table_privilege(current_user,'auth.users','UPDATE') as acceso_usuarios,
  (select count(*) from public.admin_areas a join public.admin_users b on b.user_id=a.propietario_user_id
    where a.codigo='general' and b.activo and b.estado_cuenta='activo') as propietarios_generales_activos;

-- Comprobar status, estado, acciones de auditoría, restricciones de duplicados y referencias.
select conrelid::regclass as objeto,conname,pg_get_constraintdef(oid) as definicion
from pg_constraint where connamespace='public'::regnamespace
  and conrelid in ('public.course_enrollments'::regclass,'public.lesson_progress'::regclass,
    'public.admin_audit_logs'::regclass,'public.admin_ownership_transfers'::regclass,
    'public.camp_registrations'::regclass,'public.velada_registros'::regclass,
    'public.biometric_operations'::regclass,'public.biometric_credentials'::regclass,'public.biometric_security'::regclass)
order by 1,2;

-- Verificar reglas de inscripción y reinscripción, bloqueo, vínculos y cambios de cuenta.
select p.oid::regprocedure as firma,p.prosecdef as security_definer,
  p.proowner::regrole as propietario,p.proconfig as configuracion,
  has_function_privilege('service_role',p.oid,'EXECUTE') as servicio,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated,
  pg_get_functiondef(p.oid) as definicion
from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f' and
  (p.proname in ('enroll_in_course','biometric_attempt','biometric_session_is_verified','admin_login_throttle','biometric_profile',
    'biometric_finalize_authentication','biometric_finalize_registration','biometric_finalize_password_recovery',
    'admin_gestionar_cuenta','admin_aceptar_transferencia','velada_crear_registro',
    'get_camp_ticket','permanece_complete_lesson') or p.proname like 'biometric_operation_%')
order by 1;

-- Revisar también vistas que puedan modificar datos y funciones con privilegios elevados.
select c.oid::regclass as objeto,c.relkind,c.relrowsecurity,r.rolname as rol
from pg_class c cross join pg_roles r
where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','p')
  and r.rolname in ('anon','authenticated') and
  (has_table_privilege(r.oid,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') or
    has_any_column_privilege(r.oid,c.oid,'INSERT,UPDATE'))
order by 1,4;

select p.oid::regprocedure as firma,r.rolname as rol
from pg_proc p cross join pg_roles r
where p.pronamespace='public'::regnamespace and p.prosecdef and p.prokind='f'
  and r.rolname in ('anon','authenticated') and has_function_privilege(r.oid,p.oid,'EXECUTE')
order by 1,2;

select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies
where (schemaname='storage' and tablename='objects') or
  (schemaname='public' and tablename in ('profiles','biometric_operations','biometric_verified_sessions','camp_registrations',
    'asistencias_eventos','church_memberships','course_enrollments','course_lessons','lesson_progress'))
order by 1,2,3;

-- Identificar triggers y vistas que deleguen en funciones con más permisos.
select t.tgrelid::regclass as tabla,pg_get_triggerdef(t.oid) as trigger,
  p.oid::regprocedure as funcion,p.prosecdef,pg_get_functiondef(p.oid) as definicion
from pg_trigger t join pg_proc p on p.oid=t.tgfoid
join pg_class c on c.oid=t.tgrelid where not t.tgisinternal and c.relnamespace='public'::regnamespace
order by 1,2;

select table_name,is_updatable,is_insertable_into,view_definition from information_schema.views
where table_schema='public' and (is_updatable='YES' or is_insertable_into='YES'
  or table_name='resumen_asistencias_eventos') order by table_name;

-- Una fila por función. En consume las tres columnas de permisos deben ser falsas.
with expected(signature,returns_as) as (values
  ('public.biometric_operation_session_active(uuid,uuid)','boolean'),
  ('public.biometric_operation_start(uuid,uuid,uuid,text,jsonb,text,text)','boolean'),
  ('public.biometric_operation_discard(uuid,uuid,uuid,boolean)','jsonb'),
  ('public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)','jsonb')
)
select e.signature,p.oid is not null and p.prorettype=e.returns_as::regtype as contrato,
  p.prosecdef as security_definer,has_function_privilege('anon',p.oid,'EXECUTE') as anon,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated,
  has_function_privilege('service_role',p.oid,'EXECUTE') as service_role,
  has_function_privilege(current_user,p.oid,'EXECUTE') as propietario_puede_ejecutar,
  (p.prosrc like '%course.enroll%' or p.prosrc like '%profile.confirm%') as revisar_lista_interna
from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
order by 1;
rollback;
