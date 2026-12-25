begin;
-- El esquema privado no se expone en la Data API. Ninguna sesión histórica
-- tiene una fila de prueba de contraseña en admin_flow.
do $$
begin
  if exists (select from public.admin_sessions group by token_hash having count(*)>1)
     or exists (select from pg_attribute where attrelid='public.admin_users'::regclass
       and attname='email' and not attisdropped and (atttypid<>'text'::regtype or attnotnull))
  then raise exception 'Revisar sesiones duplicadas o tipo de correo'; end if;
  if not exists (select from pg_index i join pg_attribute c on c.attrelid=i.indrelid
    where i.indrelid='public.admin_sessions'::regclass and c.attname='token_hash'
    and i.indisvalid and i.indisunique and i.indnkeyatts=1 and i.indkey[0]=c.attnum and i.indpred is null)
  then create unique index admin_sessions_token_guard on public.admin_sessions(token_hash); end if;
end $$;
alter table public.admin_users add column if not exists email text;
alter table public.admin_users enable row level security;
alter table public.admin_sessions enable row level security;

create table bio_tx.admin_credentials (
  id text primary key check(length(id) between 1 and 1400 and id ~ '^[A-Za-z0-9_-]+$'),
  device uuid not null unique default gen_random_uuid(),
  admin_id uuid not null references public.admin_users(user_id),
  public_key text not null check(length(public_key)<=4096 and public_key ~ '^[A-Za-z0-9_-]+$'),
  counter bigint not null check(counter between 0 and 4294967295),
  transports text[] not null, device_type text not null, backed_up boolean not null,
  created_at timestamptz not null default clock_timestamp(), last_used_at timestamptz,
  revoked_at timestamptz
);
create index admin_devices_by_owner on bio_tx.admin_credentials(admin_id) where revoked_at is null;

create table bio_tx.admin_security (
  admin_id uuid primary key references public.admin_users(user_id),
  failures int not null default 0, locked_until timestamptz,
  starts int not null default 0, window_start timestamptz,
  activation_hash text, activation_until timestamptz
);
create table bio_tx.admin_flow (
  session_id uuid primary key references public.admin_sessions(id) on delete cascade,
  credential_id text references bio_tx.admin_credentials(id),
  verified_at timestamptz, enroll_until timestamptz,
  challenge text, purpose text, deadline timestamptz, activation_hash text,
  operation_id uuid, payload jsonb, nonce text, attachment bytea
);
alter table bio_tx.admin_credentials enable row level security;
alter table bio_tx.admin_security enable row level security;
alter table bio_tx.admin_flow enable row level security;
revoke all on all tables in schema bio_tx from public,anon,authenticated,service_role;

create function bio_tx.admin_enabled(b public.admin_users)
returns boolean language sql volatile set search_path='' as $$
  select b.activo is true and (b.estado_cuenta='activo' or
    (b.estado_cuenta='suspendido' and b.suspendido_hasta is not null and b.suspendido_hasta<=clock_timestamp()))
$$;

-- El titular de la BD verifica la identidad fuera de banda antes de emitir
-- el primer código. Solo es válido para una cuenta sin dispositivos activos.
create function bio_tx.issue_admin_enrollment(p_username text)
returns text language plpgsql set search_path='' as $$
declare actor public.admin_users; code text:=replace(gen_random_uuid()::text,'-','');
begin
  select * into strict actor from public.admin_users b where b.username=p_username
    and bio_tx.admin_enabled(b) and b.password_hash is not null for update;
  if exists(select from bio_tx.admin_credentials where admin_id=actor.user_id and revoked_at is null)
    then raise exception 'Use an existing device'; end if;
  insert into bio_tx.admin_security(admin_id,activation_hash,activation_until)
    values(actor.user_id,encode(sha256(convert_to(code,'UTF8')),'hex'),clock_timestamp()+interval '15 minutes')
    on conflict(admin_id) do update set activation_hash=excluded.activation_hash,activation_until=excluded.activation_until;
  return code;
end $$;

-- Resolver la cookie dentro de cada transacción. Bloquear primero al titular
-- para serializar altas, revocaciones, cambios de clave y consumo concurrente.
create function bio_tx.admin_context(token text)
returns uuid language plpgsql set search_path='' as $$
declare owner_id uuid; sid uuid;
begin
  if token is null or token !~ '^[a-f0-9]{64}$' then return null; end if;
  select b.user_id into owner_id from public.admin_users b join public.admin_sessions s on s.admin_user_id=b.user_id
    where s.token_hash=token and bio_tx.admin_enabled(b) and b.password_hash is not null for update of b;
  if not found then return null; end if;
  select s.id into sid from public.admin_sessions s join bio_tx.admin_flow f on f.session_id=s.id
    where s.token_hash=token and s.admin_user_id=owner_id and s.revoked_at is null and s.expires_at>clock_timestamp()
      and (f.credential_id is null or exists(select from bio_tx.admin_credentials d
        where d.id=f.credential_id and d.admin_id=owner_id and d.revoked_at is null))
    for update of s,f;
  return sid;
end $$;

create function public.admin_open_session(p_username text,p_version text,p_token text,p_old text)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor public.admin_users; sid uuid;
begin
  if p_username is null or p_username !~ '^[a-z0-9._-]{3,40}$' or p_token is null
    or p_token !~ '^[a-f0-9]{64}$' or p_token=p_old then return false; end if;
  select * into actor from public.admin_users b where b.username=p_username and bio_tx.admin_enabled(b)
    and b.password_hash is not null and encode(sha256(convert_to(b.password_hash,'UTF8')),'hex')=p_version for update;
  if not found then return false; end if;
  insert into bio_tx.admin_security(admin_id) values(actor.user_id) on conflict do nothing;
  if exists(select from bio_tx.admin_security where admin_id=actor.user_id and locked_until>clock_timestamp())
    then return false; end if;
  update public.admin_sessions set revoked_at=clock_timestamp() where token_hash=p_old and revoked_at is null;
  insert into public.admin_sessions(admin_user_id,token_hash,expires_at)
    values(actor.user_id,p_token,clock_timestamp()+interval '10 minutes') returning id into sid;
  insert into bio_tx.admin_flow(session_id) values(sid);
  return true;
end $$;

create function public.admin_session_state(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=bio_tx.admin_context(p_token); result jsonb;
begin
  select jsonb_build_object('sessionId',s.id,'user_id',b.user_id,'username',b.username,
      'verified',f.verified_at is not null and f.credential_id is not null,
      'mustChange',b.debe_cambiar_password,'registered',exists(select from bio_tx.admin_credentials d
        where d.admin_id=b.user_id and d.revoked_at is null),
      'enrollAllowed',coalesce(f.enroll_until>clock_timestamp(),false))
    || case when f.verified_at is not null and not b.debe_cambiar_password then
      jsonb_build_object('nombre',b.nombre,'email',b.email,'created_at',b.created_at,'activo',b.activo,
        'devices',coalesce((select jsonb_agg(jsonb_build_object('id',d.device,'current',d.id=f.credential_id,
          'createdAt',d.created_at,'lastUsed',d.last_used_at) order by d.created_at)
          from bio_tx.admin_credentials d where d.admin_id=b.user_id and d.revoked_at is null),'[]'::jsonb))
    else '{}'::jsonb end into result
  from public.admin_sessions s join public.admin_users b on b.user_id=s.admin_user_id
    join bio_tx.admin_flow f on f.session_id=s.id where s.id=sid;
  return result;
end $$;

create function public.admin_close_session(p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_token ~ '^[a-f0-9]{64}$' then
    update public.admin_sessions set revoked_at=clock_timestamp() where token_hash=p_token and revoked_at is null;
    update bio_tx.admin_flow set challenge=null,purpose=null,deadline=null,operation_id=null,enroll_until=null,
      nonce=null,payload=null,attachment=null,activation_hash=null where session_id in
        (select id from public.admin_sessions where token_hash=p_token);
  end if;
end $$;

-- Los datos de una firma pendiente se descartan también cuando expira
-- o se revoca la sesión. Se conservan las credenciales y el registro histórico.
create function bio_tx.clear_admin_proof(sid uuid)
returns void language sql set search_path='' as $$
  update bio_tx.admin_flow set challenge=null,purpose=null,deadline=null,operation_id=null,
    nonce=null,payload=null,attachment=null,activation_hash=null where session_id=sid
$$;
create function bio_tx.admin_cleanup() returns void language sql set search_path='' as $$
  update bio_tx.admin_flow set challenge=null,purpose=null,deadline=null,operation_id=null,
    nonce=null,payload=null,attachment=null,activation_hash=null
    where deadline<=clock_timestamp();
  update bio_tx.admin_security set activation_hash=null,activation_until=null where activation_until<=clock_timestamp();
$$;
do $$ begin
  if exists(select from pg_extension where extname='pg_cron') then
    perform cron.schedule('monte-sion-admin-cleanup','* * * * *','select bio_tx.admin_cleanup()');
  end if;
end $$;
revoke all on all functions in schema bio_tx from public,anon,authenticated,service_role;
revoke all on function public.admin_open_session(text,text,text,text),public.admin_session_state(text),
  public.admin_close_session(text) from public,anon,authenticated;
grant execute on function public.admin_open_session(text,text,text,text),public.admin_session_state(text),
  public.admin_close_session(text) to service_role;
revoke all on public.admin_sessions from service_role;
commit;
