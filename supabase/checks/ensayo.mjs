// Generador local. No abre conexiones ni lee variables de Supabase.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const files = [
  "20261224150000_biometric_foundation.sql",
  "20261224150100_biometric_operations.sql",
  "20261224150150_biometric_admin_sessions.sql",
  "20261224150200_biometric_admin.sql",
  "20261224150250_biometric_admin_proofs.sql",
  "20261224150300_biometric_protocol.sql",
  "20261224150400_biometric_permissions.sql",
]
const read = path => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n").trim()

export function rehearsalSQL() {
  const snapshot = read("admin_preflight.sql")
    .match(/-- INICIO RESUMEN DE CONSERVACION\n([\s\S]+?)\n-- FIN RESUMEN DE CONSERVACION/)?.[1]
  if (!snapshot) throw Error("Falta la consulta de conservación")
  const steps = files.map(file => {
    const body = read("../migrations/" + file).match(/^begin;\n([\s\S]+)\ncommit;$/i)?.[1]
    if (!body || /\b(commit|rollback|abort|start\s+transaction)\b|\bbegin\s*;/i.test(body))
      throw Error("Revisar los límites de la transacción en " + file)
    return "-- " + file + "\n" + body
  })

  return `-- MONTE SION · SOLO PARA UNA COPIA DE PRUEBAS AISLADA. NO EJECUTAR EN PRODUCCIÓN.
-- Este ensayo adquiere bloqueos y ejecuta DDL. Ejecutar COMPLETO hasta ROLLBACK.
-- No genera códigos ni llama a las RPC históricas con identidades reales.
begin;
set local lock_timeout='3s';
set local timezone='UTC';
do $check$
begin
  if to_regnamespace('bio_tx') is not null or to_regprocedure('public.admin_session_state(text)') is not null
    or to_regprocedure('public.biometric_member_profile(uuid,uuid)') is not null then
    raise exception 'La copia ya contiene objetos del borrador. Revisar su historial.';
  end if;
  if (select count(*) from public.admin_users)<>3 then raise exception 'Se esperaban tres cuentas originales'; end if;
end $check$;
create temporary table ms_antes on commit drop as
${snapshot}

${steps.join("\n\n")}

create temporary table ms_despues on commit drop as
${snapshot}
do $check$
begin
  if exists(select * from pg_temp.ms_antes except select * from pg_temp.ms_despues)
    or exists(select * from pg_temp.ms_despues except select * from pg_temp.ms_antes)
    or exists(select from bio_tx.links) or exists(select from bio_tx.admin_credentials)
    or exists(select from bio_tx.admin_flow) then
    raise exception 'Hay cambios inesperados en los datos, las vinculaciones o las políticas';
  end if;
end $check$;

-- Probar los CHECK en una tabla temporal vacía. No se copian filas, FK ni disparadores.
create temporary table ms_formato (like public.biometric_operations including constraints) on commit drop;
insert into pg_temp.ms_formato(id,user_id,session_id,operation,payload,nonce,challenge,state,created_at,expires_at)
select gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),tipo,
  jsonb_build_object('data','{}'::jsonb,'adminSession',null,'revision',repeat('a',64)),
  repeat('A',43),repeat('B',43),'pending',now(),now()+interval '90 seconds'
from unnest(array['course.enroll','profile.confirm','profile.update','course.cancel','lesson.complete',
  'attendance.read','camp.ticket','camp.checkin','velada.cancel','camp.cancel','velada.register','camp.register','route.save']) tipo;
update pg_temp.ms_formato set created_at=now()-interval '100 seconds',expires_at=now()-interval '10 seconds',
  state='cancelled',used_at=now(),payload=null;

select label as control,filas,'sin cambios' as resultado from pg_temp.ms_despues
union all select 'Tipos de operación en tabla temporal',count(*),'CHECK compatible' from pg_temp.ms_formato
order by 1;
rollback;
`
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const sql = rehearsalSQL()
  const file = join(mkdtempSync(join(tmpdir(),"monte-sion-")), "ensayo-solo-en-copia.sql")
  writeFileSync(file,sql,{flag:"wx"})
  console.log(file)
}
