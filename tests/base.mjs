import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
export async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public.biometric_session_is_verified() returns boolean language sql as $$select current_setting('test.verified',true)='true'$$;
 insert into auth.users values ('${account(1)}'),('${account(2)}'),('${account(3)}');`);
  for (const file of ["01-comunidad", "02-bienvenida-opcional"])
    await db.exec(
      await readFile(
        new URL("../supabase/" + file + ".sql", import.meta.url),
        "utf8",
      ),
    );
  const run = (i, sql, params = [], verified = !!i) =>
    db.transaction(async (t) => {
      await t.exec(
        `set local role ${i ? "authenticated" : "anon"};set local test.uid='${i ? account(i) : ""}';set local test.verified='${verified}'`,
      );
      return (await t.query(sql, params)).rows[0]?.data;
    });
  const rpc = (i, name, p, v) =>
    run(
      i,
      "select public.ms_community_" + name + "($1::jsonb) as data",
      [JSON.stringify(p)],
      v,
    );
  return {
    db,
    run,
    rpc,
    read: (i, p, v) => rpc(i, "read", p, v),
    write: (i, p, v) => rpc(i, "write", p, v),
  };
}
function account(i) {
  return "00000000-0000-4000-8000-00000000000" + i;
}
