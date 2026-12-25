begin;
-- Una sola prueba pendiente por sesión. El servidor verifica WebAuthn y
-- PostgreSQL vuelve a resolver la cookie, permisos, desafío y contador.
create function bio_tx.admin_fail(uid uuid)
returns void language sql set search_path='' as $$
  update bio_tx.admin_security set failures=case when failures>=2 then 0 else failures+1 end,
    locked_until=case when failures>=2 then clock_timestamp()+interval '60 seconds' end
    where admin_id=uid and (locked_until is null or locked_until<=clock_timestamp())
$$;

create function bio_tx.review_admin(sid uuid,k text,p jsonb)
returns jsonb language plpgsql set search_path='' set timezone='UTC' as $$
declare uid uuid; info jsonb; ver text;
begin
  if sid is null or k is null or k not like 'admin.%' or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>1048576 then raise exception 'Invalid input'; end if;
  select admin_user_id into strict uid from public.admin_sessions where id=sid;
  if exists(select from bio_tx.admin_security where admin_id=uid and locked_until>clock_timestamp())
    then raise exception 'Locked'; end if;
  info:=bio_tx.admin_action(k,uid,sid,p,false);
  select encode(sha256(convert_to(jsonb_build_array(info->'summary',info->'revision',
    f.verified_at,d.id,d.public_key)::text,'UTF8')),'hex') into strict ver
    from bio_tx.admin_flow f join bio_tx.admin_credentials d on d.id=f.credential_id where f.session_id=sid;
  return jsonb_build_object('revision',ver,'summary',info->'summary');
end $$;

create function public.admin_review(p_token text,p_kind text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return bio_tx.review_admin(bio_tx.admin_context(p_token),p_kind,p_data);
end $$;

create function public.admin_start_proof(p_token text,p_kind text,p_challenge text,p_activation text,p_op jsonb,p_file text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=bio_tx.admin_context(p_token); uid uuid; f bio_tx.admin_flow; sec bio_tx.admin_security;
  until_at timestamptz; first_code text; files bytea; allowed jsonb; info jsonb;
begin
  if sid is null or p_kind is null or p_challenge is null or p_challenge !~ '^[A-Za-z0-9_-]{43}$'
    then return null; end if;
  select admin_user_id into strict uid from public.admin_sessions where id=sid;
  select * into strict f from bio_tx.admin_flow where session_id=sid;
  update bio_tx.admin_security set
    starts=case when window_start>clock_timestamp()-interval '60 seconds' then starts+1 else 1 end,
    window_start=case when window_start>clock_timestamp()-interval '60 seconds' then window_start else clock_timestamp() end
    where admin_id=uid and (locked_until is null or locked_until<=clock_timestamp()) returning * into sec;
  if not found or sec.starts>12 then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'transports',transports)),'[]') into allowed
    from bio_tx.admin_credentials where admin_id=uid and revoked_at is null
      and (p_kind in ('registration','authentication') or id=f.credential_id);
  if p_kind='registration' then
    if f.verified_at is null then
      if jsonb_array_length(allowed)>0 or sec.activation_hash is null or sec.activation_until<=clock_timestamp()
        or sec.activation_until is null or sec.activation_hash is distinct from p_activation then
        perform bio_tx.admin_fail(uid);
        return null;
      end if;
      first_code:=sec.activation_hash;
    elsif f.enroll_until is null or f.enroll_until<=clock_timestamp() then return null; end if;
  elsif p_kind='authentication' then
    if f.verified_at is not null or jsonb_array_length(allowed)=0 then return null; end if;
  else
    info:=bio_tx.review_admin(sid,p_kind,p_op#>'{payload,data}');
    if p_op->>'id' is null or coalesce(p_op->>'nonce','') !~ '^[A-Za-z0-9_-]{43}$'
       or (p_op#>>'{payload,adminSession}')::uuid is distinct from sid
       or p_op#>>'{payload,revision}' is distinct from info->>'revision' then return null; end if;
    if p_kind='admin.avatar' then
      files:=decode(p_file,'base64');
      if files is null or octet_length(files) not between 1 and 2097152 or
        encode(sha256(files),'hex') is distinct from p_op#>>'{payload,data,attachment,digest}' then return null; end if;
    end if;
  end if;
  until_at:=clock_timestamp()+interval '90 seconds';
  update bio_tx.admin_flow set challenge=p_challenge,purpose=p_kind,deadline=until_at,activation_hash=first_code,
    operation_id=(p_op->>'id')::uuid,nonce=p_op->>'nonce',payload=p_op->'payload',attachment=files
    where session_id=sid;
  return jsonb_build_object('credentials',allowed,'expiresAt',until_at);
end $$;

create function public.admin_pending_proof(p_token text,p_kind text,p_id uuid,p_credential text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=bio_tx.admin_context(p_token); result jsonb;
begin
  select jsonb_build_object('challenge',f.challenge,'payload',f.payload,'nonce',f.nonce,
    'credential',d.id,'publicKey',d.public_key,'transports',d.transports,'counter',d.counter,
    'file',encode(f.attachment,'base64')) into result
  from bio_tx.admin_flow f join public.admin_sessions s on s.id=f.session_id
    join public.admin_users b on b.user_id=s.admin_user_id
    join bio_tx.admin_security sec on sec.admin_id=s.admin_user_id
    left join bio_tx.admin_credentials d on d.admin_id=s.admin_user_id and d.id=p_credential and d.revoked_at is null
  where f.session_id=sid and f.purpose=p_kind and f.operation_id is not distinct from p_id
    and f.deadline>clock_timestamp() and (sec.locked_until is null or sec.locked_until<=clock_timestamp())
    and (p_kind in ('authentication','registration') or
      (d.id=f.credential_id and (not b.debe_cambiar_password or p_kind='admin.password')));
  return result;
end $$;

create function public.admin_discard_proof(p_token text,p_id uuid,p_challenge text,p_failed boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare sid uuid:=bio_tx.admin_context(p_token); uid uuid;
begin
  select s.admin_user_id into uid from public.admin_sessions s join bio_tx.admin_flow f on s.id=f.session_id
    where f.session_id=sid and f.deadline>clock_timestamp() and
    ((p_id is not null and f.operation_id=p_id) or (f.operation_id is null and f.challenge=p_challenge));
  if not found then return false; end if;
  perform bio_tx.clear_admin_proof(sid);
  if p_failed then perform bio_tx.admin_fail(uid); end if;
  return true;
end $$;

create function public.admin_finish_proof(p_token text,p_kind text,p_id uuid,p_challenge text,p_result jsonb,p_next text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare sid uuid:=bio_tx.admin_context(p_token); uid uuid; f bio_tx.admin_flow; info jsonb;
  cid text:=p_result->>'credential'; n bigint:=(p_result->>'counter')::bigint;
  failed constant jsonb:='{"ok":false}';
begin
  select * into f from bio_tx.admin_flow where session_id=sid and challenge=p_challenge and purpose=p_kind
    and operation_id is not distinct from p_id and deadline>clock_timestamp();
  if not found then return failed; end if;
  select admin_user_id into strict uid from public.admin_sessions where id=sid;
  perform bio_tx.clear_admin_proof(sid);
  if n is null or n not between 0 and 4294967295 or cid is null or not exists(
    select from bio_tx.admin_security where admin_id=uid and (locked_until is null or locked_until<=clock_timestamp()))
    then return failed; end if;
  begin
    if p_kind='registration' then
      if f.verified_at is null then
        update bio_tx.admin_security set activation_hash=null,activation_until=null where admin_id=uid
          and activation_hash=f.activation_hash and activation_until>clock_timestamp()
          and not exists(select from bio_tx.admin_credentials where admin_id=uid and revoked_at is null);
        if not found then raise exception 'Invalid grant'; end if;
      elsif f.enroll_until is null or f.enroll_until<=clock_timestamp() then raise exception 'Invalid grant'; end if;
      if exists(select from public.biometric_credentials where id=cid) then raise exception 'Credential already used'; end if;
      insert into bio_tx.admin_credentials(id,admin_id,public_key,counter,transports,device_type,backed_up)
        values(cid,uid,p_result->>'publicKey',n,array(select jsonb_array_elements_text(p_result->'transports')),
          p_result->>'deviceType',(p_result->>'backedUp')::boolean);
      update bio_tx.admin_flow set enroll_until=null where session_id=sid;
    else
      if p_kind<>'authentication' and cid is distinct from f.credential_id then raise exception 'Wrong key'; end if;
      update bio_tx.admin_credentials set counter=n,last_used_at=clock_timestamp()
        where id=cid and admin_id=uid and revoked_at is null and counter=(p_result->>'previous')::bigint
          and (n>counter or (counter=0 and n=0));
      if not found then raise exception 'Invalid counter'; end if;
      if p_kind='authentication' then
        if f.verified_at is not null or p_next is null or p_next !~ '^[a-f0-9]{64}$' or p_next=p_token
          then raise exception 'Invalid rotation'; end if;
        update public.admin_sessions set token_hash=p_next,expires_at=clock_timestamp()+interval '8 hours' where id=sid;
        update bio_tx.admin_flow set verified_at=clock_timestamp(),credential_id=cid where session_id=sid;
      else
        info:=bio_tx.review_admin(sid,p_kind,f.payload->'data');
        if info->>'revision' is distinct from f.payload->>'revision' then raise exception 'Changed review'; end if;
        info:=bio_tx.admin_action(p_kind,uid,sid,f.payload->'data',true);
      end if;
    end if;
    if f.deadline<=clock_timestamp() or not exists(select from public.admin_sessions
      where id=sid and expires_at>clock_timestamp() and (revoked_at is null or p_kind in ('admin.password','admin.revoke')))
      then raise exception 'Expired'; end if;
    update bio_tx.admin_security set failures=0,locked_until=null where admin_id=uid;
    return jsonb_build_object('ok',true,'value',info->'value','message',info->>'message');
  exception when others then
    perform bio_tx.admin_fail(uid);
    return failed;
  end;
end $$;
revoke all on all functions in schema bio_tx from public,anon,authenticated,service_role;
do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.admin_review(text,text,jsonb)'::regprocedure,
    'public.admin_start_proof(text,text,text,text,jsonb,text)'::regprocedure,
    'public.admin_pending_proof(text,text,uuid,text)'::regprocedure,
    'public.admin_finish_proof(text,text,uuid,text,jsonb,text)'::regprocedure,
    'public.admin_discard_proof(text,uuid,text,boolean)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
  if to_regprocedure('public.biometric_profile(uuid,uuid)') is not null then
    revoke execute on function public.biometric_profile(uuid,uuid) from public,anon,authenticated;
  end if;
end $$;
commit;
