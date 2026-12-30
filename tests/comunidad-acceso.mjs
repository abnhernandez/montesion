import { test } from "node:test";
import assert from "node:assert/strict";
import {
  communityNext,
  parseIntent,
  reactions,
  url,
} from "../app/comunidad/model.ts";

test("regreso a la misma conversación, búsqueda, sala o sección privada", () => {
  const destinations = [
    [
      { view: "feed", topic: "oracion", q: "fe & gratitud", offset: 12 },
      "post",
    ],
    [{ view: "thread", post: "18" }, "comment"],
    [{ view: "thread", post: "18", offset: 24 }, "comment-19"],
    [{ view: "feed" }, "save-2"],
    [{ view: "chat", topic: "general" }, "chat-43"],
    [{ view: "members", q: "José" }],
    [{ view: "friends" }],
    [{ view: "feed", filter: "saved" }],
    [{ view: "dm", peer: "00000000-0000-4000-8000-000000000001" }],
  ];
  for (const [query, intent] of destinations) {
    const target = url(query, intent);
    assert.equal(communityNext(target), target);
  }
});

test("cada reacción conserva la elección y el identificador", () => {
  for (const reaction of Object.keys(reactions)) {
    const intent = `react-42-${reaction}`;
    const target = url({ view: "thread", post: "12" }, intent);
    assert.equal(parseIntent(intent), intent);
    assert.equal(communityNext(target), target);
  }
});

test("el retorno solo acepta rutas y acciones de la comunidad", () => {
  for (const value of [
    null,
    [],
    "//example.org",
    "https://example.org",
    "/comunidad/../admin",
    "/comunidad/moderacion",
    "/comunidad-falsa",
    "/login",
  ]) {
    assert.equal(communityNext(value), undefined);
  }
  for (const intent of [
    "delete-18",
    "react-1-invalid",
    "save-foo",
    "chat-1-2",
  ]) {
    assert.equal(communityNext("/comunidad?continuar=" + intent), "/comunidad");
  }
  assert.equal(
    communityNext("/comunidad?offset=5&next=/admin&topic=foo"),
    "/comunidad",
  );
});
