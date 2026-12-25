-- Antes y después en la misma instancia, con acceso al catálogo como propietario.
-- Solo lectura. Comparar en privado los resúmenes de conservación. No publicarlos.
begin read only;
set local search_path = pg_catalog;
set local timezone = 'UTC';

select count(*) as cuentas, count(*) filter (where activo and estado_cuenta='activo') as activas,
  count(*) filter (where debe_cambiar_password) as deben_cambiar_clave,
  count(*) filter (where password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$') as bcrypt,
  count(*) filter (where username !~ '^[a-z0-9._-]{3,40}$' or username is null) as revisar_usuarios,
  count(*)-count(distinct lower(trim(username))) as colisiones_normalizadas,
  (select count(*) from public.biometric_credentials d join public.admin_users b on b.user_id=d.user_id) as coincidencias_uuid,
  (select count(*) from public.admin_areas g join public.admin_users b on b.user_id=g.propietario_user_id
    where g.codigo='general' and g.activo and b.activo and b.estado_cuenta='activo') as titulares_generales_activos
from public.admin_users;

-- La nueva columna email se excluye de la comparación. Se incluyen los hashes
-- existentes dentro del resumen agregado, nunca en las filas de resultados.
-- INICIO RESUMEN DE CONSERVACION
with snapshots(label,items) as (
  select 'cuentas',jsonb_agg(to_jsonb(a)-'email' order by a.user_id) from public.admin_users a
  union all select 'áreas',jsonb_agg(to_jsonb(g) order by g.id) from public.admin_areas g
  union all select 'permisos',jsonb_agg(to_jsonb(m) order by to_jsonb(m)::text) from public.admin_area_members m
  union all select 'transferencias',jsonb_agg(to_jsonb(t) order by t.id) from public.admin_ownership_transfers t
  union all select 'credenciales previas',jsonb_agg(to_jsonb(d) order by d.id) from public.biometric_credentials d
  union all select 'políticas monte_bio',jsonb_agg(to_jsonb(p) order by p.schemaname,p.tablename,p.policyname)
    from pg_policies p where p.policyname like 'monte\_bio\_%'
)
select label,coalesce(jsonb_array_length(items),0) as filas,
  encode(sha256(convert_to(coalesce(items,'[]')::text,'UTF8')),'hex') as resumen
from snapshots order by label;
-- FIN RESUMEN DE CONSERVACION

select c.oid::regclass as tabla, a.attname as columna,format_type(a.atttypid,a.atttypmod) as tipo,
  a.attnotnull as obligatoria,pg_get_expr(d.adbin,d.adrelid) as valor_predeterminado
from pg_class c join pg_attribute a on a.attrelid=c.oid
left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')
  and (c.relname like 'admin\_%' or c.relname like 'biometric\_%')
  and a.attnum>0 and not a.attisdropped order by 1,a.attnum;

select c.conrelid::regclass as tabla,c.conname,c.convalidated,pg_get_constraintdef(c.oid) as regla
from pg_constraint c join pg_class x on x.oid=c.conrelid left join pg_class y on y.oid=c.confrelid
where (x.relnamespace='public'::regnamespace and (x.relname like 'admin\_%' or x.relname like 'biometric\_%'))
   or (y.relnamespace='public'::regnamespace and (y.relname like 'admin\_%' or y.relname like 'biometric\_%'))
order by 1,2;

select tablename,indexname,indexdef from pg_indexes where schemaname='public'
  and (tablename like 'admin\_%' or tablename like 'biometric\_%') order by 1,2;

select c.oid::regclass as tabla,c.relrowsecurity,c.relforcerowsecurity,c.relowner::regrole as propietario,
  p.policyname,p.permissive,p.roles,p.cmd,p.qual,p.with_check
from pg_class c join pg_namespace n on n.oid=c.relnamespace
left join pg_policies p on p.schemaname=n.nspname and p.tablename=c.relname
where n.nspname in ('public','bio_tx') and c.relkind in ('r','p')
  and (c.relname like 'admin\_%' or c.relname like 'biometric\_%') order by 1,5;

select p.oid::regprocedure as funcion,p.prosecdef,p.proowner::regrole as propietario,p.proconfig,
  has_function_privilege('anon',p.oid,'execute') as anon,
  has_function_privilege('authenticated',p.oid,'execute') as autenticado,
  has_function_privilege('service_role',p.oid,'execute') as servicio,
  (select array_agg(pg_describe_object(d.classid,d.objid,d.objsubid)) from pg_depend d
    where d.refclassid='pg_proc'::regclass and d.refobjid=p.oid) as dependientes
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind='f'
  and (n.nspname='bio_tx' or (n.nspname='public' and
    (p.proname like 'admin\_%' or p.proname like 'biometric\_%' or
     p.prosrc ~* '(admin_users|admin_sessions|biometric_profile|biometric_session_is_verified)'))) order by 1;

-- Revisar a nivel local, especialmente roles heredados y concesiones por columna.
select c.oid::regclass as tabla,r.rolname,r.rolbypassrls,
  has_any_column_privilege(r.oid,c.oid,'SELECT') as lee,
  has_any_column_privilege(r.oid,c.oid,'INSERT,UPDATE') as escribe,
  has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE') as elimina
from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join pg_roles r
where n.nspname in ('public','bio_tx') and c.relkind in ('r','p')
  and (c.relname like 'admin\_%' or c.relname like 'biometric\_%')
  and r.rolname in ('anon','authenticated','service_role') order by 1,2;

select to_regnamespace('bio_tx') is not null as esquema_previo,
  to_regprocedure('public.biometric_profile(uuid,uuid)') is not null as perfil_historico,
  to_regprocedure('public.biometric_member_profile(uuid,uuid)') is not null as perfil_miembro,
  to_regprocedure('public.admin_session_state(text)') is not null as sesion_nueva,
  exists(select from public.admin_sessions group by token_hash having count(*)>1) as tokens_duplicados;
rollback;
