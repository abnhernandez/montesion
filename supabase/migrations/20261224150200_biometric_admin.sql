begin;
create function bio_tx.admin_action(k text,u uuid,a uuid,p jsonb,apply_change boolean)
returns jsonb language plpgsql set search_path='' set timezone='UTC' as $$
declare
  actor public.admin_users; person public.admin_users; area public.admin_areas;
  transfer public.admin_ownership_transfers; ev public.eventos; review public.resenas;
  summary text[]; revision text; msg text:='Operación administrativa completada.'; result jsonb;
  target uuid:=(p->>'id')::uuid; dest uuid; entity uuid; ids uuid[]; names text[];
  entity_key text;
  op text:=p->>'op'; log_action text:=k; details jsonb:='{}';
begin
  select b.* into strict actor from public.admin_users b
    join public.admin_sessions x on x.admin_user_id=b.user_id
    join bio_tx.admin_flow f on f.session_id=x.id
    join bio_tx.admin_credentials d on d.id=f.credential_id and d.admin_id=b.user_id
    where x.id=a and b.user_id=u and x.revoked_at is null and x.expires_at>clock_timestamp()
      and bio_tx.admin_enabled(b) and f.verified_at is not null and d.revoked_at is null
      and (not b.debe_cambiar_password or k='admin.password')
    for update of b for share of x,f,d;
  if k in ('admin.area','admin.transfer','admin.create','admin.manage','admin.link','admin.unlink','admin.activate','admin.revoke_all') then
    perform 1 from public.admin_areas where codigo='general' and activo and propietario_user_id=actor.user_id for share;
    if not found or actor.estado_cuenta<>'activo' then raise exception 'Owner required'; end if;
  end if;
  revision:=actor.username;
  case k
  when 'admin.activate','admin.revoke_all' then
    select * into strict person from public.admin_users b where b.user_id=target and b.user_id<>actor.user_id for update;
    dest:=person.user_id;
    revision:=concat(revision,'/',person.username,'/',(select string_agg(device::text,',' order by device)
      from bio_tx.admin_credentials where admin_id=dest and revoked_at is null));
    if k='admin.activate' then
      if not bio_tx.admin_enabled(person) or exists(select from bio_tx.admin_credentials where admin_id=dest and revoked_at is null)
        then raise exception 'Check enrollment'; end if;
      summary:=array['Autorizar primer dispositivo de @'||person.username,'Entrega el código solo tras verificar su identidad. Vence en 15 minutos.'];
      if apply_change then result:=jsonb_build_object('code',bio_tx.issue_admin_enrollment(person.username)); end if;
    else
      summary:=array['Revocar todos los dispositivos y sesiones de @'||person.username,'Será necesario autorizar el registro de nuevo.'];
      if apply_change then
        update bio_tx.admin_credentials set revoked_at=clock_timestamp() where admin_id=dest and revoked_at is null;
        update public.admin_sessions set revoked_at=clock_timestamp() where admin_user_id=dest and revoked_at is null;
        update bio_tx.admin_security set activation_hash=null,activation_until=null where admin_id=dest;
      end if;
    end if;
  when 'admin.enroll' then
    summary:=array['Autorizar otro dispositivo para @'||actor.username,'El permiso caduca en dos minutos.'];
    if apply_change then
      update bio_tx.admin_flow set enroll_until=clock_timestamp()+interval '2 minutes' where session_id=a;
    end if;
  when 'admin.revoke' then
    select id into strict entity_key from bio_tx.admin_credentials
      where device=target and admin_id=actor.user_id and revoked_at is null for update;
    summary:=array['Revocar dispositivo de @'||actor.username,target::text,'Se cerrarán sus sesiones.'];
    if apply_change then
      update bio_tx.admin_credentials set revoked_at=clock_timestamp() where id=entity_key;
      update public.admin_sessions set revoked_at=clock_timestamp()
        where id in (select session_id from bio_tx.admin_flow where credential_id=entity_key)
          and admin_user_id=actor.user_id and revoked_at is null;
      update bio_tx.admin_flow set enroll_until=null where session_id in
        (select id from public.admin_sessions where admin_user_id=actor.user_id);
    end if;
    details:=jsonb_build_object('device',target);
  when 'admin.link','admin.unlink','admin.manage' then
    select * into strict person from public.admin_users where user_id=target and user_id<>actor.user_id for update;
    dest:=person.user_id;
    revision:=concat(revision,'/',person.estado_cuenta,'/',person.activo,'/',person.suspendido_hasta);
    if k='admin.manage' then
      if op not in ('activar','suspender','bloquear','restablecer','eliminar') or op is null
        or (op='suspender' and coalesce((p->>'until')::timestamptz<=clock_timestamp(),true)) then
        raise exception 'Invalid administrative operation';
      end if;
      summary:=array_remove(array['Administrar cuenta · '||op,person.nombre||' (@'||person.username||')',p->>'reason',p->>'until'],null);
      if apply_change then
        perform public.admin_gestionar_cuenta(p_actor=>actor.user_id,p_target=>dest,p_operacion=>op,
          p_hash=>p->>'hash',p_hasta=>(p->>'until')::timestamptz,p_motivo=>p->>'reason');
        if op in ('suspender','bloquear','restablecer','eliminar') then
          update bio_tx.admin_security set activation_hash=null,activation_until=null where admin_id=dest;
          update public.admin_sessions set revoked_at=clock_timestamp()
            where admin_user_id=dest and revoked_at is null;
        end if;
        if op='restablecer' then
          update public.admin_users set debe_cambiar_password=true where user_id=dest and password_hash=p->>'hash';
          if not found then raise exception 'Reset rejected'; end if;
          result:=jsonb_build_object('seed',p->>'seed'); end if;
        if op='eliminar' then
          update bio_tx.admin_credentials set revoked_at=clock_timestamp() where admin_id=dest and revoked_at is null;
          update public.admin_users set email=null where user_id=dest;
          delete from bio_tx.links where admin_id=dest;
        end if;
      end if;
      details:=jsonb_build_object('operacion',op);
    elsif k='admin.link' then
      if not person.activo or person.estado_cuenta<>'activo' then raise exception 'Inactive account'; end if;
      select au.id into strict entity from auth.users au where lower(au.email)=lower(p->>'email')
        and au.email_confirmed_at is not null and exists(select from public.biometric_credentials where user_id=au.id)
        for share;
      if exists(select from bio_tx.links where admin_id=dest or user_id=entity) then raise exception 'Already linked'; end if;
      summary:=array['Aprobar vínculo biométrico',person.nombre||' (@'||person.username||')',p->>'email',entity::text];
      if apply_change then
        insert into bio_tx.links(admin_id,user_id,approved_by) values(dest,entity,actor.user_id);
      end if;
      details:=jsonb_build_object('user_id',entity);
    else
      select user_id into strict entity from bio_tx.links where admin_id=dest for update;
      summary:=array['Revocar vínculo y cerrar sesiones',person.nombre||' (@'||person.username||')',entity::text];
      if apply_change then
        delete from bio_tx.links where admin_id=dest;
        update public.admin_sessions set revoked_at=clock_timestamp() where admin_user_id=dest and revoked_at is null;
      end if;
      details:=jsonb_build_object('user_id',entity);
    end if;
  when 'admin.profile','admin.create' then
    if coalesce(p->>'username','') !~ '^[a-z0-9._-]{3,40}$' or length(trim(coalesce(p->>'nombre',''))) not between 2 and 120
       or (p->>'email' is not null and (length(p->>'email')>254 or p->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
       or (k='admin.create' and (length(coalesce(p->>'hash',''))<>60 or length(coalesce(p->>'seed',''))<>64))
       then raise exception 'Invalid account'; end if;
    revision:=concat(revision,'/',actor.nombre,'/',actor.email);
    if exists(select from public.admin_users where username=p->>'username' and (k='admin.create' or user_id<>actor.user_id)) then
      raise exception 'Username taken';
    end if;
    summary:=array[case when k='admin.create' then 'Crear administrador' else 'Actualizar mi perfil administrativo' end,
      p->>'nombre','@'||(p->>'username'),coalesce(p->>'email','Sin correo electrónico')];
    if apply_change then
      if k='admin.create' then
        insert into public.admin_users(nombre,username,email,password_hash,activo,estado_cuenta,debe_cambiar_password)
          values(p->>'nombre',p->>'username',p->>'email',p->>'hash',true,'activo',true) returning user_id into dest;
        result:=jsonb_build_object('seed',p->>'seed');
        log_action:='cuenta.creada';
      else
        dest:=actor.user_id;
        update public.admin_users set nombre=p->>'nombre',username=p->>'username',email=p->>'email' where user_id=dest;
        log_action:='perfil.actualizado';
      end if;
      details:=jsonb_build_object('nombre',p->>'nombre','username',p->>'username');
    end if;
  when 'admin.password' then
    if length(coalesce(p->>'hash',''))<>60 or encode(sha256(convert_to(actor.password_hash,'UTF8')),'hex') is distinct from p->>'previous' then
      raise exception 'Password changed';
    end if;
    summary:=array['Cambiar contraseña administrativa','Cerrar todas las sesiones de @'||actor.username];
    if apply_change then
      update public.admin_users set password_hash=p->>'hash',debe_cambiar_password=false where user_id=actor.user_id;
      update public.admin_sessions set revoked_at=clock_timestamp() where admin_user_id=actor.user_id and revoked_at is null;
      log_action:='perfil.password_cambiada';
    end if;
  when 'admin.avatar' then
    summary:=array['Actualizar foto de @'||actor.username,p->>'filename',(p->>'size')||' bytes'];
    if apply_change then
      update public.admin_users set avatar_url=p->>'url' where user_id=actor.user_id;
      details:=jsonb_build_object('ruta_storage',p#>>'{attachment,path}');
      log_action:='perfil.foto_actualizada';
    end if;
  when 'admin.area' then
    if exists(select from public.admin_areas where codigo=p->>'code') then raise exception 'Duplicate area'; end if;
    summary:=array['Crear área',p->>'nombre',p->>'code'];
    if apply_change then
      insert into public.admin_areas(nombre,codigo) values(p->>'nombre',p->>'code') returning id into area.id;
      log_action:='area.creada'; details:=p;
    end if;
  when 'admin.transfer','admin.accept' then
    if k='admin.accept' then
      select * into strict transfer from public.admin_ownership_transfers
        where id=target and nuevo_user_id=actor.user_id and estado='pendiente' for update;
      target:=transfer.area_id; dest:=actor.user_id;
    else dest:=(p->>'target')::uuid; end if;
    select * into strict area from public.admin_areas where id=target for update;
    select * into strict person from public.admin_users where user_id=dest and activo and estado_cuenta='activo' for share;
    if area.propietario_user_id=dest or (k='admin.accept' and transfer.anterior_user_id is distinct from area.propietario_user_id)
       or person.debe_cambiar_password or not exists(select from bio_tx.admin_credentials where admin_id=dest and revoked_at is null for share) then raise exception 'Unavailable transfer'; end if;
    summary:=array[case when k='admin.accept' then 'Aceptar propiedad' else 'Transferir propiedad' end,area.nombre,'@'||person.username];
    revision:=concat(revision,'/',area.propietario_user_id);
    if apply_change then
      if k='admin.accept' then
        perform public.admin_aceptar_transferencia(p_transfer_id=>transfer.id,p_aceptante_user_id=>actor.user_id);
      else
        insert into public.admin_ownership_transfers(area_id,anterior_user_id,nuevo_user_id,solicitado_por)
          values(area.id,area.propietario_user_id,dest,actor.user_id) returning id into transfer.id;
        log_action:='propiedad.transferencia_solicitada';
      end if;
      details:=jsonb_build_object('transferencia_id',transfer.id);
    end if;
  when 'admin.event.create','admin.event.edit','admin.event.delete' then
    if k<>'admin.event.create' then
      select * into strict ev from public.eventos where id=target for update;
      revision:=concat(revision,'/',to_jsonb(ev)::text);
    elsif target is not null then raise exception 'Unexpected id'; end if;
    if k='admin.event.delete' then
      summary:=array['Eliminar evento de forma definitiva',ev.titulo,ev.fecha_inicio::text];
      if apply_change then delete from public.eventos where id=target; end if;
    else
      ids:=array(select jsonb_array_elements_text(p->'speakers')::uuid);
      select array_agg(x.nombre order by x.id) into names from (
        select id,nombre from public.oradores_invitados where id=any(ids) and activo
          and (evento_id is null or evento_id=target) order by id for update
      ) x;
      if coalesce(cardinality(names),0)<>cardinality(ids) then raise exception 'Unavailable speaker'; end if;
      summary:=array_remove(array[case when target is null then 'Crear evento' else 'Editar evento' end,
        p->>'titulo',p->>'estado',to_char((p->>'inicio')::timestamptz at time zone 'America/Mexico_City','DD/MM/YYYY HH24:MI')||' · Oaxaca',
        'Fin · '||to_char((p->>'fin')::timestamptz at time zone 'America/Mexico_City','DD/MM/YYYY HH24:MI'),
        p->>'lugar',p->>'descripcion',p->>'imagen_url','Oradores · '||coalesce(array_to_string(names,', '),'Sin selección'),
        (select string_agg(concat_ws(' · ',item->>'nombre',nullif(item->>'descripcion','')),E'\n')
          from jsonb_array_elements(p->'newSpeakers') item)],null);
      if apply_change then
        if target is null then
          insert into public.eventos(titulo,descripcion,lugar,fecha_inicio,fecha_fin,imagen_url,estado)
            values(p->>'titulo',p->>'descripcion',p->>'lugar',(p->>'inicio')::timestamptz,(p->>'fin')::timestamptz,
              p->>'imagen_url',p->>'estado') returning id into target;
        else
          update public.eventos set titulo=p->>'titulo',descripcion=p->>'descripcion',lugar=p->>'lugar',
            fecha_inicio=(p->>'inicio')::timestamptz,fecha_fin=(p->>'fin')::timestamptz,imagen_url=p->>'imagen_url',
            estado=p->>'estado' where id=target;
          update public.oradores_invitados set evento_id=null where evento_id=target and not(id=any(ids));
        end if;
        update public.oradores_invitados set evento_id=target where id=any(ids);
        insert into public.oradores_invitados(nombre,descripcion,activo,orden,evento_id)
          select item->>'nombre',item->>'descripcion',true,ord-1,target
          from jsonb_array_elements(p->'newSpeakers') with ordinality as x(item,ord);
      end if;
    end if;
    details:=jsonb_build_object('id',target);
  when 'admin.review.save','admin.review.visibility','admin.review.delete' then
    if target is not null then
      select * into strict review from public.resenas where id=target for update;
      revision:=concat(revision,'/',to_jsonb(review)::text);
    elsif k<>'admin.review.save' then raise exception 'Missing review'; end if;
    if k='admin.review.save' then
      summary:=array_remove(array['Guardar reseña',p->>'autor',p->>'comentario',
          (p->>'calificacion')||' de 5',p->>'fuente',p->>'url_fuente',p->>'avatar_url',
          p->>'fecha_publicacion',p->>'fecha_relativa','Orden · '||(p->>'orden'),
          case when (p->>'visible')::boolean then 'Visible' else 'Oculta' end],null);
      if apply_change then
        if target is null then
          insert into public.resenas(autor,comentario,calificacion,fecha_publicacion,fuente,url_fuente,avatar_url,visible,orden,fecha_relativa)
            values(p->>'autor',p->>'comentario',(p->>'calificacion')::int,(p->>'fecha_publicacion')::timestamptz,
              p->>'fuente',p->>'url_fuente',p->>'avatar_url',(p->>'visible')::boolean,(p->>'orden')::int,p->>'fecha_relativa')
            returning id into target;
        else
          update public.resenas set autor=p->>'autor',comentario=p->>'comentario',calificacion=(p->>'calificacion')::int,
            fecha_publicacion=(p->>'fecha_publicacion')::timestamptz,fuente=p->>'fuente',url_fuente=p->>'url_fuente',
            avatar_url=p->>'avatar_url',visible=(p->>'visible')::boolean,orden=(p->>'orden')::int,
            fecha_relativa=p->>'fecha_relativa' where id=target;
        end if;
      end if;
    elsif k='admin.review.visibility' then
      summary:=array[case when (p->>'visible')::boolean then 'Publicar reseña' else 'Ocultar reseña' end,review.autor];
      if apply_change then update public.resenas set visible=(p->>'visible')::boolean where id=target; end if;
    else
      summary:=array['Eliminar definitivamente la reseña',review.autor];
      if apply_change then delete from public.resenas where id=target; end if;
    end if;
    details:=jsonb_build_object('id',target);
  else raise exception 'Unexpected operation';
  end case;
  if apply_change then
    insert into public.admin_audit_logs(actor_user_id,target_user_id,area_id,actor_username_snapshot,accion,detalles)
      values(actor.user_id,dest,area.id,actor.username,log_action,details);
  end if;
  return jsonb_build_object('summary',summary,'revision',revision,'message',msg,'value',result);
end $$;
revoke all on function bio_tx.admin_action(text,uuid,uuid,jsonb,boolean) from public,anon,authenticated,service_role;
commit;
