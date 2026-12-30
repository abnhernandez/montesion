import assert from "node:assert/strict";
import { setup } from "./base.mjs";
const { db, read, write, run } = await setup();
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
} finally {
  await db.close();
}
