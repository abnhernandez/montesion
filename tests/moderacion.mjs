// Solo PostgreSQL local en memoria. El consumidor de prueba simula una autorización de un único uso.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setup } from "./base.mjs";
const { db, read, write, run } = await setup();
try {
  const a = "11111111-1111-4111-8111-111111111111",
    u = "00000000-0000-4000-8000-000000000003";
  await db.exec(`create role service_role;
 create table public.admin_users(user_id uuid primary key,activo bool,estado_cuenta text,suspendido_hasta timestamptz);
 insert into admin_users values('${a}',true,'activo',null);
 create table public.biometric_operations(id uuid primary key,operation text check(operation in ('profile.confirm','course.enroll','attendance.confirm')),payload jsonb);
 create function public.biometric_operation_start(uuid,uuid,uuid,p_operation text,jsonb,text,text) returns boolean language plpgsql as $$
 begin if p_operation not in ('profile.confirm','course.enroll','attendance.confirm') then return false;end if;return true;end $$;
 create function public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint) returns jsonb language sql as $$
 delete from public.biometric_operations where id=$1 and operation=$4 and $5='valid' returning jsonb_build_object('ok',true,'payload',payload)
 $$;`);
  await db.exec(
    await readFile(
      new URL("../supabase/03-moderacion.sql", import.meta.url),
      "utf8",
    ),
  );
  const q = async (sql, p = []) => (await db.query(sql, p)).rows[0]?.data;
  const panel = (p) =>
    q("select public.ms_moderation_panel($1,$2,$3) data", [
      a,
      u,
      JSON.stringify(p),
    ]);
  await assert.rejects(panel({ view: "audit" }), /denied/);
  await db.exec(`insert into ms_social.moderators values('${a}','${u}')`);
  await assert.rejects(
    run(1, "select public.ms_moderation_panel(null,null,'{}') data"),
    /permission denied/,
  );
  assert.equal(
    await q(
      "select biometric_operation_start(null,null,null,'community.moderate',null,null,null) data",
    ),
    true,
  );
  const who = [null];
  for (const i of [1, 2, 3]) {
    await write(i, { op: "profile", name: "Persona " + i });
    who.push((await read(i, {})).me.id);
  }
  const send = (i, op, args) => write(i, { op, actor: who[i], ...args });
  async function prepare(
    kind,
    id,
    scope = "one",
    selected = [],
    serious = false,
  ) {
    const tree = await panel({ view: "branch", kind, id });
    const op = crypto.randomUUID();
    await q(
      "insert into biometric_operations values($1,'community.moderate',$2)",
      [
        op,
        JSON.stringify({
          admin: a,
          kind,
          id,
          scope,
          selected,
          serious,
          reason: "Infracción de ejemplo",
          version: tree.version,
        }),
      ],
    );
    return async (proof = "valid") =>
      (
        await q(
          "select public.ms_moderation_commit($1,$2,$3,null,'community.moderate',$4,null,0,1) data",
          [a, op, u, proof],
        )
      ).ok;
  }
  const post = (
    await send(1, "post", {
      topic: "vida",
      title: "Título original",
      body: "Mensaje",
    })
  ).id;
  const c = (await send(2, "comment", { id: post, body: "Uno" })).id;
  const stale = await prepare("entry", post, "all");
  await send(3, "comment", { id: post, parent: c, body: "Dos" });
  assert.equal(await stale(), false);
  const del = await prepare("entry", post, "some", [c]);
  assert.equal(await del("invalid"), false);
  assert.equal(await del(), true);
  assert.equal(await del(), false);
  assert.equal((await read(0, { view: "thread", post })).post, null);
  const replacement = (await read(0, {})).items[0];
  assert.equal(replacement.comments, 1);
  const t = await read(0, { view: "thread", post: replacement.id });
  assert.equal(t.items[0].body, "Dos");
  assert.equal(t.items[0].reply, null);
  assert.ok(!(await read(3, {})).notice);
  assert.ok(!(await read(0, {})).notice);
  assert.equal((await panel({ view: "audit" })).rows.length, 1);
  console.log(
    "OK · rol, confirmación única, cambios concurrentes y supervivencia de respuestas",
  );
  const room = { topic: "general", view: "chat" };
  const ids = [];
  for (let i = 0; i < 5; i++)
    ids.push(
      (await send(1, "chat", { topic: "general", body: "Mensaje " + i })).id,
    );
  await send(2, "chat", {
    topic: "general",
    body: "Conservar",
    parent: ids[0],
  });
  await send(2, "chat", { topic: "general", body: "Retirar", parent: ids[1] });
  for (let j = 0; j < 5; j++) {
    const commit = await prepare(
      "message",
      ids[j],
      j === 1 ? "all" : "one",
      [],
      true,
    );
    assert.equal(await commit(), true);
    const m = await read(1, {});
    assert.equal(m.restricted, j >= 1);
    assert.equal(m.expelled, j === 4);
    if (j >= 1)
      await assert.rejects(
        send(1, "chat", { topic: "general", body: "Prueba" }),
        /restricted/,
      );
    if (j >= 1 && j < 4)
      assert.equal(
        Math.round((Date.parse(m.until) - Date.now()) / 3600000),
        [0, 24, 168, 720][j],
      );
  }
  assert.deepEqual(
    (await read(0, room)).items.map((x) => [x.body, x.reply]),
    [["Conservar", null]],
  );
  assert.equal((await panel({ view: "members" })).rows[0].strikes, 5);
  assert.equal((await panel({ view: "members" })).rows[1].strikes, 0);
  for (let i = 0; i < 6; i++) {
    const m = await read(1, {});
    assert.equal((await send(2, "ack", { id: m.notice.id })).notice, null);
    assert.match(
      (await send(1, "ack", { id: m.notice.id })).notice,
      /Infracción/,
    );
    assert.equal((await send(1, "ack", { id: m.notice.id })).notice, null);
  }
  assert.ok(!(await read(1, {})).notice);
  console.log(
    "OK · aviso privado, 24 h, 7 días, 30 días, expulsión y sin penalizar a terceros",
  );
  await send(2, "request", { peer: who[3] });
  await send(3, "accept", { peer: who[2] });
  const msg = await send(2, "dm", { peer: who[3], body: "Solo reportado" });
  const branch = { view: "branch", id: msg.id, kind: "message" };
  assert.equal(await panel(branch), null);
  await send(3, "report", { id: msg.id });
  assert.equal((await panel(branch)).rows.length, 1);
  assert.equal((await panel({ view: "reports" })).rows.length, 1);
  assert.equal(await (await prepare("message", msg.id))(), true);
  console.log("OK · acceso a mensajes privados limitado a reportes");
} finally {
  await db.close();
}
