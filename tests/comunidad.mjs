import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setup } from "./base.mjs";
const { db, read, write, run, rpc } = await setup();
try {
  const guest = await read(0, {});
  assert.equal(guest.items.length, 3);
  assert.equal(guest.verified, false);
  await assert.rejects(
    write(0, { op: "profile", name: "Anon" }),
    /permission denied/,
  );
  await assert.rejects(
    write(1, { op: "profile", name: "Testeando" }, false),
    /verify_session/,
  );
  for (const i of [0, 1])
    await assert.rejects(
      run(i, "select * from ms_social.messages"),
      /permission denied/,
    );
  console.log("OK · público, sesión pendiente y tablas privadas");
  const actors = [null];
  for (const i of [1, 2, 3]) {
    await write(i, { op: "profile", name: "Vecino " + i });
    actors.push((await read(i, {})).me.id);
  }
  const send = (i, op, args = {}) =>
    write(i, { actor: actors[i], op, ...args });
  await assert.rejects(send(2, "profile", { name: "Vecino 1" }), /name_taken/);
  const { id } = await send(1, "post", {
    topic: "vida",
    body: "Hola",
    title: "Bienvenida",
  });
  await assert.rejects(
    send(2, "edit", { id, actor: actors[1], title: "Mal", body: "Otro" }),
    /verify_session/,
  );
  await assert.rejects(
    send(2, "edit", { id, title: "Mal", body: "Otro" }),
    /gone/,
  );
  await send(1, "edit", { id, title: "Saludos", body: "¡Hola!" });
  const { id: parent } = await send(2, "comment", { id, body: "Gracias" });
  await send(3, "comment", { id, parent, body: "Respuesta" });
  await assert.rejects(
    send(1, "comment", { id: "1", parent, body: "No" }),
    /gone/,
  );
  const thread = { view: "thread", post: id };
  assert.equal((await read(0, thread)).items[0].reply.body, "Gracias");
  assert.equal(
    (await read(1, { topic: "vida", q: "saludos" })).items.length,
    1,
  );
  for (const target of [id, parent]) {
    for (const emoji of ["like", "pray", "celebrate", "hug", "light", "heart"])
      await send(2, "react", { id: target, emoji });
    const t = await read(0, thread),
      e = target === id ? t.post : t.items[1];
    assert.deepEqual(e.counts, { heart: 1 });
    assert.equal(e.mine, null);
    await send(2, "react", { id: target, emoji: null });
  }
  assert.deepEqual((await read(0, thread)).post.counts, {});
  await send(1, "save", { id, value: true });
  assert.equal((await read(1, { filter: "saved" })).items.length, 1);
  assert.equal((await read(2, { filter: "saved" })).items.length, 0);
  assert.equal((await read(0, { filter: "saved" })).denied, true);
  console.log("OK · autoría, comentarios, respuestas, reacciones y guardados");
  const peer = actors[2],
    dm = { view: "dm", peer },
    room = { view: "chat", topic: "general" };
  await assert.rejects(send(1, "request", { peer: actors[1] }), /invalid_peer/);
  await send(1, "request", { peer });
  assert.equal(
    (await read(2, { view: "friends" })).items[0].relation,
    "received",
  );
  await assert.rejects(send(1, "accept", { peer }), /gone/);
  await assert.rejects(send(1, "dm", { peer, body: "Antes" }), /friends_only/);
  await send(2, "accept", { peer: actors[1] });
  await send(1, "dm", { peer, body: "Privado", topic: "general" });
  await send(2, "chat", { topic: "general", body: "Público" });
  assert.equal(
    (await read(2, { ...dm, peer: actors[1] })).items[0].body,
    "Privado",
  );
  const inbox = { view: "rooms", peer };
  assert.equal((await read(1, inbox)).inbox[0].person.id, peer);
  assert.equal((await read(2, inbox)).inbox[0].body, "Privado");
  assert.equal((await read(1, inbox, false)).inbox, undefined);
  for (const i of [0, 3]) {
    assert.ok(!JSON.stringify(await read(i, inbox)).includes("Privado"));
    assert.equal((await read(i, dm)).denied, true);
    assert.deepEqual(
      (await read(i, { ...room, peer })).items.map((m) => m.body),
      ["Público"],
    );
  }
  assert.equal((await read(1, dm, false)).denied, true);
  await send(1, "remove", { peer });
  assert.deepEqual((await read(2, inbox)).inbox, []);
  assert.equal((await read(2, { view: "dm", peer: actors[1] })).denied, true);
  console.log(
    "OK · solicitudes, mensajes privados, sesión caducada y desvinculación",
  );
  await send(2, "delete", { id: parent });
  assert.equal((await read(0, thread)).items[0].reply, null);
  await send(1, "delete", { id });
  assert.equal((await read(0, thread)).post, null);
  for (let i = 0; i < 13; i++)
    await send(1, "post", { title: "Prueba", topic: "vida", body: "Hola" });
  assert.equal((await read(0, {})).items.length, 12);
  assert.equal((await read(0, { offset: 12 })).items.length, 5);
  console.log("OK · borrado y paginación");

  await db.exec(`
    alter table auth.users add column raw_user_meta_data jsonb, add column email text;
    create schema bio_tx;
    create table bio_tx.personal(user_id uuid primary key, display_name text);
    update auth.users set raw_user_meta_data = '{"full_name":"Ana de Auth"}';
    insert into bio_tx.personal select id, 'Ana María de los Ángeles Fernández López'
      from auth.users where id::text like '%1' or id::text like '%2';
    update auth.users set raw_user_meta_data = '{}', email = 'privado@test.invalid' where id::text like '%3';
  `);
  const sql = await readFile(new URL("../supabase/06-nombre-cuenta.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const accountName = "Ana María de los Ángeles Fernández López";
  assert.equal((await read(0, {})).accountName, undefined);
  assert.equal((await read(1, {}, false)).accountName, undefined);
  await assert.rejects(write(1, { op: "profile" }, false), /verify_session/);
  await assert.rejects(run(1, "select ms_social.account_name()"), /permission denied/);
  assert.equal((await read(1, {})).me.name, "Vecino 1");
  await assert.rejects(send(1, "chat", { topic: "general", body: "Anterior" }), /profile_required/);
  for (const i of [1, 2]) {
    assert.equal((await read(i, {})).accountName, accountName);
    await write(i, { op: "profile", name: "Nombre ajeno" });
    const me = (await read(i, {})).me;
    assert.equal(me.id, actors[i]);
    assert.equal(me.name, accountName);
  }
  assert.notEqual(actors[1], actors[2]);
  assert.equal((await read(0, {})).items[0].author.name, accountName);
  assert.equal((await read(0, room)).items[0].author.name, accountName);
  await send(1, "chat", { topic: "general", body: "Actual" });
  assert.equal((await read(0, room)).items[0].author.id, actors[1]);
  assert.equal((await read(3, {})).accountName, null);
  await assert.rejects(write(3, { op: "profile", name: "Otro" }), /invalid_name/);
  await db.exec(`update auth.users set raw_user_meta_data='{"full_name":"  Luis  Pérez  "}' where id::text like '%3'`);
  await write(3, { op: "profile" });
  assert.equal((await read(3, {})).me.name, "Luis Pérez");
  console.log("OK · nombre de la cuenta, homónimos, historial y privacidad del correo");

  const profiles = await readFile(
    new URL("../supabase/07-perfiles.sql", import.meta.url),
    "utf8",
  );
  await db.exec(profiles);
  await db.exec(profiles);
  const profile = (i, peer, offset = 0, verified = !!i) =>
    rpc(i, "profile", { peer, offset }, verified);
  const own = await profile(1, actors[1]);
  assert.equal(own.profile.person.relation, "self");
  assert.equal(own.profile.posts, 13);
  assert.equal(own.items.length, 12);
  assert.equal(own.more, true);
  assert(own.items.every((e) => e.author.id === actors[1] && e.title));
  const lastPage = await profile(0, actors[1], 12);
  assert.equal(lastPage.more, false);
  assert.equal(lastPage.items.length, 1);
  assert(BigInt(own.items.at(-1).id) > BigInt(lastPage.items[0].id));
  const other = await profile(1, actors[2]);
  assert.equal(other.profile.person.name, own.profile.person.name);
  assert.deepEqual(other.items, []);
  assert.equal(other.profile.posts, 0);
  const target = own.items[0].id;
  await send(2, "comment", { id: target, body: "Mi comentario" });
  await send(2, "react", { id: target, emoji: "heart" });
  await send(2, "save", { id: target, value: true });
  await send(2, "request", { peer: actors[1] });
  const guestProfile = await profile(0, actors[1]);
  assert.equal(guestProfile.profile.person.relation, "none");
  assert.equal(guestProfile.profile.comments, 1);
  assert.equal(guestProfile.profile.reactions, 1);
  assert.equal(guestProfile.items[0].mine, null);
  assert.equal(guestProfile.items[0].saved, false);
  assert.equal(guestProfile.inbox, undefined);
  assert(!JSON.stringify(guestProfile).includes("Privado"));
  assert(!JSON.stringify(guestProfile).includes("privado@test.invalid"));
  const sender = await profile(2, actors[1]);
  assert.equal(sender.profile.person.relation, "sent");
  assert.equal(sender.items[0].saved, true);
  assert.equal(sender.items[0].mine, "heart");
  assert.equal(
    (await profile(1, actors[2])).profile.person.relation,
    "received",
  );
  assert.equal((await profile(0, actors[2])).items.length, 0);
  await send(1, "accept", { peer: actors[2] });
  assert.equal((await profile(2, actors[1])).profile.person.relation, "friend");
  assert.equal(
    (await profile(2, actors[1], 0, false)).profile.person.relation,
    "none",
  );
  const brand = await profile(0, "comunidad");
  assert(
    brand.items.length >= 3 && brand.items.every((e) => e.author === null),
  );
  const hidden = "33333333-3333-4333-8333-333333333333";
  assert.equal((await profile(0, hidden)).profile, null);
  await db.exec(`insert into auth.users(id) values ('${hidden}');
    insert into ms_social.members(id,account,alias) values ('${hidden}','${hidden}','Sin publicaciones')`);
  assert.equal((await profile(0, hidden)).profile, null);
  assert.equal((await profile(1, hidden)).profile.posts, 0);
  await assert.rejects(profile(1, actors[1], 1), /invalid_offset/);
  console.log(
    "OK · perfiles, homónimos, paginación, interacciones y privacidad",
  );
} finally {
  await db.close();
}
