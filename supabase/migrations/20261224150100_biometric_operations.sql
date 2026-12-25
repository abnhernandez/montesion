begin;

-- Se evalúa con bloqueos tanto al preparar como al consumir. El resumen y
-- la versión se firman junto al JSON inmutable, incluso para acciones de lectura.
create function bio_tx.operation(k text,u uuid,s uuid,a uuid,p jsonb,apply_change boolean)
returns jsonb language plpgsql set search_path='' set timezone='UTC' as $$
declare
  summary text[]; revision text; value jsonb; message text := 'Operación confirmada.';
  course public.courses; enrollment public.course_enrollments; lesson public.course_lessons;
  camp public.camp_registrations; v public.velada_registros; event public.velada_eventos;
  name_before text; address text; target uuid := (p->>'id')::uuid;
  cancel_status text; r record; report jsonb;
begin
  if a is not null then raise exception 'Unexpected session'; end if;
  if k in ('profile.confirm','profile.update') then
    select email,coalesce(nullif(raw_user_meta_data->>'full_name',''),nullif(raw_user_meta_data->>'name',''),split_part(email,'@',1))
      into strict address,name_before from auth.users where id=u and email_confirmed_at is not null for share;
    select display_name,confirmed_at into r from bio_tx.personal where user_id=u for update;
    name_before := coalesce(r.display_name,name_before);
    revision := r.confirmed_at::text;
    if k='profile.update' then
      if length(trim(p->>'name')) not between 2 and 120 or p->>'name' is null then raise exception 'Invalid name'; end if;
      summary := array['Actualizar nombre',name_before || ' → ' || (p->>'name'),address];
      name_before := p->>'name';
      message := 'Nombre actualizado y datos confirmados.';
    else
      summary := array['Confirmar mis datos personales',name_before,address];
      message := 'Datos personales confirmados.';
    end if;
    if apply_change then
      insert into bio_tx.personal(user_id,display_name,confirmed_email,confirmed_at)
        values(u,name_before,address,clock_timestamp())
        on conflict(user_id) do update set display_name=excluded.display_name,
          confirmed_email=excluded.confirmed_email,confirmed_at=excluded.confirmed_at;
      update public.profiles set display_name=name_before where id=u;
    end if;
  elsif k in ('course.enroll','course.cancel','lesson.complete') then
    if k='lesson.complete' then
      select * into strict lesson from public.course_lessons where id=target and status='published' for share;
      select course_id into strict target from public.course_modules where id=lesson.module_id for share;
    end if;
    select c.* into strict course from public.courses c join public.churches h on h.id=c.church_id
      where c.id=target and c.status='published' and (k='lesson.complete' or h.slug=p->>'church') for share of c,h;
    perform 1 from public.church_memberships where church_id=course.church_id and user_id=u and status='active' for share;
    if not found then raise exception 'Membership required'; end if;
    select * into enrollment from public.course_enrollments where user_id=u and course_id=course.id for update;
    revision:=concat(course.updated_at,'/',enrollment.id,'/',enrollment.updated_at);
    if k='course.enroll' then
      if course.enrollment_mode<>'self_enrollment' or enrollment.status in ('active','completed') then
        raise exception 'Unavailable enrollment';
      end if;
      summary:=array['Inscribirme al curso',course.title,p->>'church'];
      message:='Te has inscrito correctamente.';
      if apply_change then
        -- Conservar las reglas de la RPC original, que usa auth.uid().
        perform set_config('request.jwt.claim.sub',u::text,true);
        perform set_config('request.jwt.claim.role','authenticated',true);
        perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s)::text,true);
        perform public.enroll_in_course(course.id);
        if not exists(select from public.course_enrollments where user_id=u and course_id=course.id and status='active') then
          raise exception 'Enrollment rejected';
        end if;
      end if;
    elsif k='course.cancel' then
      if enrollment.status is distinct from 'active' then raise exception 'Not enrolled'; end if;
      summary:=array['Cancelar mi inscripción al curso',course.title,'Conservarás tu historial de progreso.'];
      message:='Inscripción cancelada.';
      if apply_change then
        -- Detectar la ortografía admitida por el CHECK instalado.
        select case when bool_or(pg_get_constraintdef(oid) like '%''canceled''%') then 'canceled'
          else 'cancelled' end into cancel_status from pg_constraint
          where conrelid='public.course_enrollments'::regclass and contype='c';
        update public.course_enrollments set status=cancel_status,updated_at=clock_timestamp()
          where id=enrollment.id and user_id=u and status='active';
      end if;
    else
      if enrollment.status is distinct from 'active' or exists (
        select from public.lesson_progress where user_id=u and lesson_id=lesson.id
      ) then raise exception 'Lesson unavailable'; end if;
      summary:=array['Marcar lección como completada',course.title,lesson.title];
      message:='Lección completada.';
      if apply_change then
        insert into public.lesson_progress(user_id,lesson_id,completed_at,updated_at)
          values (u,lesson.id,clock_timestamp(),clock_timestamp());
      end if;
    end if;
  elsif k='route.save' then
    if not coalesce((p->>'accuracy')::numeric between 0 and 500 and
       (p->>'lat')::numeric between -90 and 90 and (p->>'lng')::numeric between -180 and 180,false)
      then raise exception 'Invalid location'; end if;
    summary:=array['Guardar origen de mi ruta a Monte Sion',(p->>'lat')||', '||(p->>'lng'),
       'Precisión aproximada de '||(p->>'accuracy')||' m'];
    if apply_change then
      insert into public.rutas_iglesia(user_id,origen_lat,origen_lng)
        values(u,(p->>'lat')::numeric,(p->>'lng')::numeric);
      value:=jsonb_build_object('lat',p->'lat','lng',p->'lng');
    end if;
  elsif k='velada.register' then
    select * into strict event from public.velada_eventos where id=(p#>>'{datos,evento_id}')::uuid
      and inscripciones_abiertas and inicio>clock_timestamp() for share;
    if p#>>'{datos,consentimiento_privacidad}' is distinct from 'true'
       or p#>>'{datos,consentimiento_participacion}' is distinct from 'true' then raise exception 'Consent required'; end if;
    summary:=array_remove(array['Solicitar inscripción · '||event.titulo,
      concat_ws(' ',p#>>'{datos,nombres}',p#>>'{datos,apellido_paterno}',p#>>'{datos,apellido_materno}'),
      p#>>'{datos,fecha_nacimiento}',p#>>'{datos,email}',p#>>'{datos,telefono}',p#>>'{datos,modalidad}',
      case when (p->>'menor')::boolean then 'Tutor · '||(p#>>'{datos,menor,tutor_nombre}') end,
      'Incluye contactos de emergencia, datos de salud y consentimientos.'],null);
    revision:=event.inicio::text;
    if apply_change then
      perform set_config('bio_tx.owner_id',u::text,true);
      select to_jsonb(public.velada_crear_registro(p->'datos')) into value;
      perform set_config('bio_tx.owner_id','',true);
      if not exists(select from public.velada_registros where biometric_owner_id=u
          and evento_id=event.id and folio=value->>'folio') or event.inicio<=clock_timestamp()
        then raise exception 'Registration failed'; end if;
      value:=jsonb_build_object('folio',value->>'folio','menor',p->'menor');
      message:=case when (p->>'menor')::boolean then 'Solicitud recibida. Falta verificar la autorización del tutor.'
        else 'Solicitud recibida. Conserva tu folio y espera confirmación.' end;
    end if;
  elsif k='camp.register' then
    select * into camp from jsonb_populate_record(null::public.camp_registrations,p->'registration');
    if camp.id is null or camp.ticket_id is null or camp.event_start is null or camp.event_start<=clock_timestamp()
      or camp.terms_accepted is not true or camp.is_minor is null
      or (camp.is_minor and (camp.guardian_id_path is null or camp.guardian_id_path is distinct from p#>>'{attachment,path}'
        or camp.guardian_signature_data_url is null or camp.guardian_signature_data_url not like 'data:image/png;base64,%'))
      or exists(select from public.camp_registrations where ticket_id=camp.ticket_id or id=camp.id)
      then raise exception 'Registration not available'; end if;
    summary:=array_remove(array['Inscripción al campamento de Monte Sion',camp.first_name||' '||camp.last_name,
      camp.birth_date::text,camp.phone,camp.church_name,camp.camp_role,camp.attendance_confirmation,
      case when camp.is_minor then 'Tutor · '||camp.guardian_name end,p#>>'{attachment,filename}',
      'Incluye datos de emergencia, salud y aceptación de los términos.'],null);
    if apply_change then
      insert into public.camp_registrations(id,ticket_id,qr_payload,status,first_name,last_name,birth_date,age,is_minor,
        curp,gender,attendance_confirmation,needs_transport,interested_in_baptism,church_name,city,camp_role,
        has_allergies,allergies_details,email,phone,emergency_name,emergency_phone,emergency_relationship,
        emergency_address,guardian_name,guardian_relationship,guardian_curp,guardian_phone,guardian_email,
        guardian_signature_data_url,guardian_id_path,terms_accepted,biometric_owner_id,event_start)
      values(camp.id,camp.ticket_id,camp.qr_payload,'registered',camp.first_name,camp.last_name,camp.birth_date,camp.age,camp.is_minor,
        camp.curp,camp.gender,camp.attendance_confirmation,camp.needs_transport,camp.interested_in_baptism,camp.church_name,
        camp.city,camp.camp_role,camp.has_allergies,camp.allergies_details,camp.email,camp.phone,camp.emergency_name,
        camp.emergency_phone,camp.emergency_relationship,camp.emergency_address,camp.guardian_name,camp.guardian_relationship,
        camp.guardian_curp,camp.guardian_phone,camp.guardian_email,camp.guardian_signature_data_url,camp.guardian_id_path,true,u,
        camp.event_start) returning * into camp;
      if camp.event_start<=clock_timestamp() then raise exception 'Already started'; end if;
      value:=jsonb_build_object('ticketId',camp.ticket_id,'firstName',camp.first_name,'lastName',camp.last_name,
        'createdAt',camp.created_at,'isMinor',camp.is_minor,'campRole',camp.camp_role,'churchName',camp.church_name,
        'phone',camp.phone,'checkedInAt',camp.checked_in_at);
      message:='Inscripción confirmada.';
    end if;
  elsif k='camp.ticket' then
    select * into strict camp from public.camp_registrations where ticket_id=p->>'ticket' and cancelled_at is null
      and (biometric_owner_id=u or biometric_owner_id is null or
        exists(select from public.profiles where id=u and role='admin' for share)) for share;
    summary:=array['Consultar ticket de campamento',camp.ticket_id];
    revision:=encode(sha256(convert_to(to_jsonb(camp)::text,'UTF8')),'hex');
    if apply_change then
      value:=jsonb_build_object('ticketId',camp.ticket_id,'firstName',camp.first_name,'lastName',camp.last_name,
        'createdAt',camp.created_at,'isMinor',camp.is_minor,'campRole',camp.camp_role,'checkedInAt',camp.checked_in_at);
    end if;
  elsif k='camp.checkin' then
    perform 1 from public.profiles where id=u and role='admin' for share;
    if not found then raise exception 'Admin required'; end if;
    select * into strict camp from public.camp_registrations where ticket_id=p->>'ticket' and cancelled_at is null for update;
    summary:=array['Registrar acceso al campamento',camp.ticket_id,camp.first_name||' '||camp.last_name,
      case when camp.checked_in_at is null then 'Registrar entrada' else 'Entrada ya registrada' end];
    revision:=camp.id::text;
    if apply_change then
      if camp.checked_in_at is null then
        update public.camp_registrations set checked_in_by=u::text,checked_in_at=clock_timestamp(),status='checked_in'
          where id=camp.id and checked_in_at is null and status='registered' and cancelled_at is null
          returning checked_in_at into strict camp.checked_in_at;
        message:='Check-in completado correctamente.';
      else message:='Este ticket ya había sido registrado en el acceso.'; end if;
      value:=jsonb_build_object('success',true,'alreadyCheckedIn',camp.status='checked_in','message',message,
        'registration',jsonb_build_object('attendeeName',camp.first_name||' '||camp.last_name,'ticketId',camp.ticket_id,
          'checkedInAt',camp.checked_in_at,'isMinor',camp.is_minor,'campRole',camp.camp_role));
    end if;
  elsif k='velada.cancel' then
    select * into strict v from public.velada_registros
      where id=target and biometric_owner_id=u and cancelled_at is null for update;
    select * into strict event from public.velada_eventos where id=v.evento_id and inicio>clock_timestamp() for share;
    summary:=array['Cancelar inscripción',event.titulo,v.folio,v.nombres||' '||v.apellido_paterno];
    revision:=event.inicio::text;
    message:='Inscripción a la velada cancelada.';
    if apply_change then
      update public.velada_registros set cancelled_at=clock_timestamp() where id=v.id and event.inicio>clock_timestamp();
      if not found then raise exception 'Already started'; end if;
    end if;
  elsif k='camp.cancel' then
    select * into strict camp from public.camp_registrations
      where id=target and biometric_owner_id=u and cancelled_at is null and status='registered'
        and checked_in_at is null and event_start>clock_timestamp() for update;
    summary:=array['Cancelar inscripción al campamento',camp.ticket_id,camp.first_name||' '||camp.last_name];
    revision:=camp.event_start::text;
    message:='Inscripción al campamento cancelada.';
    if apply_change then
      update public.camp_registrations set cancelled_at=clock_timestamp() where id=camp.id and event_start>clock_timestamp();
      if not found then raise exception 'Already started'; end if;
    end if;
  elsif k='attendance.read' then
    perform 1 from public.profiles where id=u and role in ('staff','admin') for share;
    if not found then raise exception 'Staff required'; end if;
    select jsonb_build_object('total',count(*),'registros',coalesce(jsonb_agg(t order by t.id),'[]')) into report
      from (select id,evento_id,device_type,device_brand,device_model,operating_system,browser,
        latitude,longitude,location_accuracy,location_captured_at from public.asistencias_eventos
        where evento_id=p->>'event') t;
    revision:=encode(sha256(convert_to(report::text,'UTF8')),'hex');
    summary:=array['Consultar asistencias de Cielos Abiertos',(report->>'total')||' registros con datos de dispositivo y ubicación opcionales'];
    if apply_change then value:=report; end if;
  else raise exception 'Unknown operation';
  end if;
  return jsonb_build_object('summary',summary,'revision',revision,'value',value,'message',message);
end $$;
revoke all on function bio_tx.operation(text,uuid,uuid,uuid,jsonb,boolean) from public, anon, authenticated, service_role;
commit;
