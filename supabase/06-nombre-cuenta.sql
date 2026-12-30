-- Aplicar en el proyecto que ya tiene Comunidad y los perfiles biométricos.
-- Cada miembro confirma el cambio antes de publicar su nombre en mensajes anteriores.
begin;
set local lock_timeout = '5s';

-- Dos personas pueden llamarse igual. La identidad sigue siendo members.id y
-- cada cuenta sigue teniendo un solo perfil por la restricción sobre account.
drop index if exists ms_social.member_name;
alter table ms_social.members drop constraint if exists members_alias_check;
alter table ms_social.members add constraint members_alias_check
  check (char_length(alias) between 1 and 120 and alias !~ '[[:cntrl:]]');

-- Mismo orden que Mi perfil. Nunca usar el correo como nombre público.
create or replace function ms_social.account_name()
returns text language sql stable set search_path = '' as $$
  with identity as (
    select u.email, u.raw_user_meta_data as meta, p.display_name
    from auth.users u left join bio_tx.personal p on p.user_id = u.id
    where u.id = auth.uid()
  ), candidate as (
    select btrim(regexp_replace(coalesce(
      nullif(btrim(display_name), ''),
      case when jsonb_typeof(meta->'full_name') = 'string' then nullif(btrim(meta->>'full_name'), '') end,
      case when jsonb_typeof(meta->'name') = 'string' then nullif(btrim(meta->>'name'), '') end
    ), '[[:space:]]+', ' ', 'g')) as name
    from identity
    -- profile.confirm pudo almacenar el prefijo del correo en cuentas antiguas.
    where not (coalesce(display_name = split_part(email, '@', 1), false)
      and coalesce(btrim(meta->>'full_name'), '') = '' and coalesce(btrim(meta->>'name'), '') = '')
  )
  select name from candidate
  where char_length(name) between 1 and 120 and name !~ '[@[:cntrl:]]'
    and name ~ '[[:alnum:]]'
    and lower(name) not in ('monte sion', 'comunidad monte sion', 'monte sion atzompa')
$$;

-- Conservar las funciones instaladas, sus controles de acceso, límites y moderación.
-- Solo los dos puntos de entrada públicos pueden invocarlas.
do $$
begin
  if to_regprocedure('ms_social.ms_community_read(jsonb)') is null then
    alter function public.ms_community_read(jsonb) set schema ms_social;
    alter function public.ms_community_write(jsonb) set schema ms_social;
  end if;
end $$;
revoke all on function ms_social.account_name(), ms_social.ms_community_read(jsonb),
  ms_social.ms_community_write(jsonb) from public, anon, authenticated;

create or replace function public.ms_community_read(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb := ms_social.ms_community_read(p);
begin
  if (result->>'verified')::boolean and not coalesce((result->>'restricted')::boolean, false) then
    result := result || jsonb_build_object('accountName', ms_social.account_name());
  end if;
  return result;
end $$;

create or replace function public.ms_community_write(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account_name text;
begin
  if auth.uid() is null or public.biometric_session_is_verified() is not true then
    raise exception 'verify_session';
  end if;
  if p->>'op' = 'profile' then
    account_name := ms_social.account_name();
    if account_name is null then raise exception 'invalid_name'; end if;
    -- Un cliente antiguo o una llamada directa tampoco puede elegir otro nombre.
    p := jsonb_build_object('op', 'profile', 'name', account_name);
  elsif p->>'op' in ('post', 'comment', 'chat', 'dm', 'edit', 'request', 'accept') and exists (
    select from ms_social.members m where m.account = auth.uid()
      and m.alias is distinct from ms_social.account_name()
  ) then
    -- Una pestaña antigua tampoco debe publicar con el nombre anterior.
    raise exception 'profile_required';
  end if;
  return ms_social.ms_community_write(p);
end $$;

revoke all on function public.ms_community_read(jsonb), public.ms_community_write(jsonb)
  from public, anon, authenticated;
grant execute on function public.ms_community_read(jsonb) to anon, authenticated;
grant execute on function public.ms_community_write(jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
