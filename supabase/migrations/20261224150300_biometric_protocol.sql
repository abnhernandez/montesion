begin;
create function bio_tx.denied(reason text default 'Autorización inválida, utilizada o vencida.', delay int default null)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('ok',false,'message',reason,'retryAfter',delay));
$$;

-- Acceso a los datos de revisión. El consumo y el contador pertenecen al contrato ya instalado.
create function bio_tx.guard(u uuid,s uuid,a uuid)
returns jsonb language plpgsql set search_path='' as $$
declare sec public.biometric_security; credential public.biometric_credentials; v public.biometric_verified_sessions;
begin
  select * into sec from public.biometric_security where user_id=u;
  if sec.locked_until>clock_timestamp() then
    return bio_tx.denied('Acceso temporalmente bloqueado.',greatest(1,ceil(extract(epoch from sec.locked_until-clock_timestamp()))::int));
  end if;
  if public.biometric_operation_session_active(u,s) is not true then return bio_tx.denied(); end if;
  perform 1 from auth.sessions where id=s and user_id=u for share;
  if not found then return bio_tx.denied(); end if;
  perform 1 from auth.users where id=u and email_confirmed_at is not null and
    (banned_until is null or banned_until<=clock_timestamp()) for share;
  if not found then return bio_tx.denied(); end if;
  select * into v from public.biometric_verified_sessions where session_id=s and user_id=u
    and expires_at>clock_timestamp() for share;
  if not found then return bio_tx.denied(); end if;
  if a is not null then return bio_tx.denied(); end if;
  select * into credential from public.biometric_credentials where id=v.credential_id and user_id=u for share;
  if not found then return bio_tx.denied(); end if;
  return jsonb_build_object('ok',true,'credential',credential.id,'publicKey',credential.public_key,
    'counter',credential.counter,'transports',credential.transports,'verifiedAt',v.verified_at);
end $$;

-- El resumen queda vinculado a una revisión de los datos del servidor. No se
-- guarda la clave de la credencial ni se entrega al navegador para la revisión.
create function bio_tx.revision(info jsonb,identity_data jsonb) returns text
language sql immutable set search_path='' as $$
  select encode(sha256(convert_to(jsonb_build_array(info->'summary',info->'revision',
    identity_data->'credential',identity_data->'publicKey',identity_data->'verifiedAt')::text,'UTF8')),'hex')
$$;

create function public.biometric_business_review(p_user uuid,p_session uuid,p_admin uuid,p_kind text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare identity_data jsonb; info jsonb;
begin
  identity_data:=bio_tx.guard(p_user,p_session,p_admin);
  if not (identity_data->>'ok')::boolean then return identity_data; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>1048576
    or p_kind like 'admin.%' or p_admin is not null then return bio_tx.denied(); end if;
  begin
    info:=bio_tx.operation(p_kind,p_user,p_session,p_admin,p_data,false);
  exception when others then
    return bio_tx.denied('La operación no está disponible. Revisa los datos, permisos y registros existentes.');
  end;
  return jsonb_build_object('ok',true,'summary',info->'summary','revision',bio_tx.revision(info,identity_data));
end $$;

-- Punto de entrada del servidor para las 13 acciones de miembro. La función
-- histórica mantiene su lista y sus validaciones para las dos que ya atendía.
create function public.biometric_business_start(p_id uuid,p_user_id uuid,p_session_id uuid,p_operation text,
  p_payload jsonb,p_nonce text,p_challenge text)
returns boolean language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare review jsonb; started timestamptz; prior public.biometric_operations; discarded jsonb;
begin
  if jsonb_typeof(p_payload) is distinct from 'object' then return false; end if;
  if p_id is null or p_user_id is null or p_session_id is null or p_operation is null
    or p_operation not in ('course.enroll','profile.confirm','profile.update','course.cancel','lesson.complete',
      'attendance.read','camp.ticket','camp.checkin','velada.cancel','camp.cancel','velada.register','camp.register','route.save')
    or p_nonce is null or p_nonce !~ '^[A-Za-z0-9_-]{43}$'
    or p_challenge is null or p_challenge !~ '^[A-Za-z0-9_-]{43}$' or p_nonce=p_challenge
    or jsonb_typeof(p_payload->'data') is distinct from 'object'
    or p_payload->'adminSession' is distinct from 'null'::jsonb
    or jsonb_typeof(p_payload->'revision') is distinct from 'string'
    or p_payload->>'revision' !~ '^[0-9a-f]{64}$'
    or (p_payload - 'data' - 'adminSession' - 'revision')<>'{}'::jsonb then return false; end if;

  -- Compartir el límite entre sesiones y tipos. Bloquear la prueba pendiente
  -- antes de tomar los bloqueos de credencial y negocio, como hace consume.
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));
  started:=clock_timestamp();
  if (select count(*) from public.biometric_operations where user_id=p_user_id
      and created_at>started-interval '60 seconds')>=12
    or exists(select from public.biometric_operations where id=p_id) then return false; end if;
  select * into prior from public.biometric_operations
    where user_id=p_user_id and session_id=p_session_id and state='pending' for update;
  review:=public.biometric_business_review(p_user_id,p_session_id,null,p_operation,p_payload->'data');
  if review->'ok' is distinct from 'true'::jsonb or review->'revision' is distinct from p_payload->'revision'
    then return false; end if;

  if p_operation in ('course.enroll','profile.confirm') then
    -- Un rechazo del protocolo original es definitivo.
    return public.biometric_operation_start(p_id=>p_id,p_user_id=>p_user_id,p_session_id=>p_session_id,
      p_operation=>p_operation,p_payload=>p_payload,p_nonce=>p_nonce,p_challenge=>p_challenge) is true;
  end if;

  if prior.id is not null then
    if prior.expires_at<=clock_timestamp() then
      -- Algunas versiones de discard solo retiran desafíos aún vigentes.
      update public.biometric_operations set state='cancelled',used_at=clock_timestamp(),payload=null
        where id=prior.id and user_id=p_user_id and session_id=p_session_id and state='pending';
    else
      discarded:=public.biometric_operation_discard(p_id=>prior.id,p_user_id=>p_user_id,
        p_session_id=>p_session_id,p_failed=>false);
      if discarded->'ok' is distinct from 'true'::jsonb then return false; end if;
    end if;
  end if;
  started:=clock_timestamp();
  insert into public.biometric_operations(id,user_id,session_id,operation,payload,nonce,challenge,state,created_at,expires_at)
    values(p_id,p_user_id,p_session_id,p_operation,p_payload,p_nonce,p_challenge,'pending',started,started+interval '90 seconds');
  return true;
end $$;
revoke all on function public.biometric_business_start(uuid,uuid,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.biometric_business_start(uuid,uuid,uuid,text,jsonb,text,text) to service_role;

-- La clave y el contenido salen únicamente hacia el servidor que verifica WebAuthn.
create function public.biometric_business_pending(p_user uuid,p_session uuid,p_admin uuid,p_kind text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare o public.biometric_operations; identity_data jsonb;
begin
  identity_data:=bio_tx.guard(p_user,p_session,p_admin);
  if not (identity_data->>'ok')::boolean then return identity_data; end if;
  select * into o from public.biometric_operations
    where id=p_id and user_id=p_user and session_id=p_session and state='pending'
      and operation=p_kind and expires_at>clock_timestamp() and expires_at<=created_at+interval '90 seconds'
      and (payload->>'adminSession')::uuid is not distinct from p_admin;
  if not found then return bio_tx.denied(); end if;
  return identity_data||jsonb_build_object('payload',o.payload,'nonce',o.nonce,'challenge',o.challenge,
    'digest',encode(sha256(convert_to(o.payload::text,'UTF8')),'hex'),'expiresAt',o.expires_at);
end $$;

-- El fichero viaja una sola vez desde el navegador. Se conserva en privado
-- durante la revisión y se retira al cancelar o consumir, incluso por sustitución.
create function public.biometric_attachment_stage(p_user uuid,p_session uuid,p_id uuid,p_file text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.biometric_operations; b bytea;
begin
  delete from bio_tx.attachments where expires_at<=clock_timestamp();
  select * into o from public.biometric_operations where id=p_id and user_id=p_user and session_id=p_session
    and operation='camp.register' and state='pending' and expires_at>clock_timestamp() for update;
  if not found then return bio_tx.denied(); end if;
  b:=decode(p_file,'base64');
  if encode(sha256(b),'hex') is distinct from o.payload#>>'{data,attachment,digest}' then return bio_tx.denied(); end if;
  insert into bio_tx.attachments values(o.id,b,o.expires_at);
  return jsonb_build_object('ok',true);
end $$;

create function public.biometric_attachment_take(p_user uuid,p_session uuid,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b bytea;
begin
  delete from bio_tx.attachments f using public.biometric_operations o
    where f.operation_id=o.id and o.id=p_id and o.user_id=p_user and o.session_id=p_session
      and o.state='pending' and o.expires_at>clock_timestamp() and f.expires_at>clock_timestamp()
    returning f.bytes into b;
  if not found then return bio_tx.denied(); end if;
  return jsonb_build_object('ok',true,'file',encode(b,'base64'));
end $$;

-- Solo los RPC específicos de abajo llaman a esta función privada. Ningún
-- parámetro de negocio puede sustituir al que devuelve el consumo.
create function bio_tx.commit_operation(k text,u uuid,s uuid,a uuid,op uuid,challenge text,
  credential text,previous_counter bigint,new_counter bigint,payload_digest text)
returns jsonb language plpgsql set search_path='' set timezone='UTC' as $$
declare consumed jsonb; bound jsonb; identity_data jsonb; info jsonb; deadline timestamptz;
begin
  if k like 'admin.%' or a is not null or previous_counter is null or new_counter is null
     or new_counter not between 0 and 4294967295 or (new_counter<=previous_counter and previous_counter<>0)
     or challenge is null or credential is null or payload_digest is null then return bio_tx.denied(); end if;
  select expires_at into deadline from public.biometric_operations where id=op and user_id=u and session_id=s
    and operation=k and state='pending' and expires_at>clock_timestamp()
    and expires_at<=created_at+interval '90 seconds' and (payload->>'adminSession')::uuid is not distinct from a;
  if not found then return bio_tx.denied(); end if;
  begin
    consumed:=public.biometric_operation_consume(p_id=>op,p_user_id=>u,p_session_id=>s,p_operation=>k,
      p_challenge=>challenge,p_credential_id=>credential,p_previous_counter=>previous_counter,p_new_counter=>new_counter);
    if (consumed->'ok') is distinct from 'true'::jsonb then return bio_tx.denied(); end if;
    bound:=consumed->'payload';
    if encode(sha256(convert_to(bound::text,'UTF8')),'hex') is distinct from payload_digest
       or (bound->>'adminSession')::uuid is distinct from a then raise exception 'Payload changed'; end if;
    identity_data:=bio_tx.guard(u,s,a);
    if identity_data->>'credential' is distinct from credential or (identity_data->>'counter')::bigint is distinct from new_counter
       or deadline<=clock_timestamp() then raise exception 'Session changed'; end if;
    info:=bio_tx.operation(k,u,s,a,bound->'data',false);
    if bio_tx.revision(info,identity_data) is distinct from bound->>'revision' then raise exception 'Review changed'; end if;
    info:=bio_tx.operation(k,u,s,a,bound->'data',true);
    if bio_tx.revision(info,identity_data) is distinct from bound->>'revision'
       or deadline<=clock_timestamp() or public.biometric_operation_session_active(u,s) is not true
       or a is not null then raise exception 'Expired or changed'; end if;
    return jsonb_build_object('ok',true,'message',info->'message','value',info->'value');
  exception when others then
    -- El subbloque revierte consumo, contador y cualquier efecto de negocio.
    perform public.biometric_operation_discard(p_id=>op,p_user_id=>u,p_session_id=>s,p_failed=>false);
    return bio_tx.denied('La operación cambió, venció o ya no está disponible. Vuelve a revisarla.');
  end;
end $$;

revoke all on all functions in schema bio_tx from public,anon,authenticated,service_role;
-- Cada nombre fija el tipo mediante una constante SQL, nunca por parámetro HTTP.
do $migration$
declare spec record; f regprocedure;
begin
  for spec in select * from (values
    ('profile.confirm','biometric_commit_profile_confirmation'),
    ('profile.update','biometric_commit_profile_update'),
    ('course.enroll','biometric_commit_course_enrollment'),
    ('course.cancel','biometric_commit_course_cancel'),
    ('lesson.complete','biometric_commit_lesson_complete'),
    ('attendance.read','biometric_commit_attendance_read'),
    ('camp.ticket','biometric_commit_camp_ticket'),
    ('camp.checkin','biometric_commit_camp_checkin'),
    ('velada.cancel','biometric_commit_velada_cancel'),
    ('camp.cancel','biometric_commit_camp_cancel'),
    ('camp.register','biometric_commit_camp_registration'),
    ('velada.register','biometric_commit_velada_registration'),
    ('route.save','biometric_commit_route')
  ) as operations(kind,rpc) loop
    execute format($ddl$
      create function public.%I(p_user uuid,p_session uuid,p_admin uuid,p_id uuid,p_challenge text,
        p_credential_id text,p_previous_counter bigint,p_new_counter bigint,p_digest text)
      returns jsonb language sql security definer set search_path='' as $fn$
        select bio_tx.commit_operation(%L,p_user,p_session,p_admin,p_id,p_challenge,p_credential_id,
          p_previous_counter,p_new_counter,p_digest)
      $fn$
    $ddl$,spec.rpc,spec.kind);
    execute format('revoke all on function public.%I(uuid,uuid,uuid,uuid,text,text,bigint,bigint,text) from public,anon,authenticated',spec.rpc);
    execute format('grant execute on function public.%I(uuid,uuid,uuid,uuid,text,text,bigint,bigint,text) to service_role',spec.rpc);
  end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and
    proname in ('biometric_business_review','biometric_business_pending','biometric_attachment_stage','biometric_attachment_take')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $migration$;
commit;
