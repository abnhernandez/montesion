-- Después de 06-nombre-cuenta.sql. La identidad pública es members.id.
begin;
set local lock_timeout = '5s';

create index if not exists profile_posts on ms_social.entries (author, id desc)
  where post is null;
create index if not exists public_senders on ms_social.messages (sender)
  where recipient is null;

create or replace function public.ms_community_profile(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  -- La lectura normal aplica la sesión, el modo de solo lectura y los avisos.
  result jsonb := public.ms_community_read('{"view":"forums"}'::jsonb) - 'spaces';
  viewer uuid := (result #>> '{me,id}')::uuid;
  member_id uuid;
  person jsonb;
  stats jsonb;
  items jsonb;
  start_at integer := coalesce((p->>'offset')::integer, 0);
begin
  if start_at < 0 or start_at > 100000 or start_at % 12 <> 0 then
    raise exception 'invalid_offset';
  end if;
  if p->>'peer' = 'comunidad' then
    person := jsonb_build_object('id','comunidad','name','Comunidad Monte Sion','relation','none');
  else
    member_id := (p->>'peer')::uuid;
    -- El directorio sigue siendo privado. Un visitante solo ve autores
    -- que ya figuran en publicaciones, comentarios o salas públicas.
    if (result->>'verified')::boolean
      or exists(select from ms_social.entries where author = member_id)
      or exists(select from ms_social.messages where sender = member_id and recipient is null)
    then
      person := ms_social.person(member_id, viewer);
    end if;
    if person is null then
      return result || '{"profile":null,"items":[],"more":false}'::jsonb;
    end if;
  end if;

  with posts as (
    select id from ms_social.entries
    where post is null and (author = member_id or (member_id is null and author is null))
  )
  select jsonb_build_object(
    'person', person,
    'posts', (select count(*) from posts),
    'comments', (select count(*) from posts p join ms_social.entries c on c.post = p.id),
    'reactions', (select count(*) from posts p join ms_social.reactions r on r.entry = p.id)
  ) into stats;

  select jsonb_agg(ms_social.item(e, viewer) order by e.id desc) into items
  from (
    select * from ms_social.entries
    where post is null and (author = member_id or (member_id is null and author is null))
    order by id desc limit 12 offset start_at
  ) e;
  return result || jsonb_build_object('profile',stats,'items',coalesce(items,'[]'::jsonb),
    'more',(stats->>'posts')::bigint > start_at + 12);
end $$;

revoke all on function public.ms_community_profile(jsonb) from public, anon, authenticated;
grant execute on function public.ms_community_profile(jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
