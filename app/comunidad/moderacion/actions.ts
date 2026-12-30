"use server";
import { assertAdminOrigin, getAdminSession } from "@/lib/session";
import { createAdminDb } from "@/lib/supabase/admin";
import { requireBiometricSession } from "@/lib/biometric/session";
import { bindOperation } from "@/lib/biometric/operation-binding";
import {
  cancelOperation,
  pendingOperation,
  operationOptions,
  verifyAssertion,
} from "@/lib/biometric/operations";
import type {
  Assertion,
  Preparation,
  Completion,
  Failure,
} from "@/lib/biometric/operation-types";
import type { Query, Target, List, Tree, Decision } from "./types";

const failure = (message: string): Failure => ({ ok: false, message });

async function access() {
  const admin = await getAdminSession();
  if (!admin) return null;
  const session = await requireBiometricSession().catch(() => null);
  if (!session) return null;
  return { admin: admin.user_id, moderatorSession: admin.sessionId, session };
}
type Access = NonNullable<Awaited<ReturnType<typeof access>>>;
async function panel(ctx: Access, p: Query | (Target & { view: "branch" })) {
  const { data, error } = await createAdminDb().rpc("ms_moderation_panel", {
    p_admin: ctx.admin,
    p_account: ctx.session.user.id,
    p,
  });
  if (error) console.error("[Moderación] consulta", error.code);
  return error ? null : data;
}
export async function listModeration(q: Query): Promise<List | null> {
  const ctx = await access();
  if (!ctx || !["content", "members", "audit", "reports"].includes(q?.view))
    return null;
  return panel(ctx, {
    view: q.view,
    q: String(q.q ?? "").slice(0, 80),
    offset: Number(q.offset) || 0,
  });
}
function valid(t: Target) {
  return (
    t &&
    ["entry", "message"].includes(t.kind) &&
    typeof t.id === "string" &&
    /^\d{1,19}$/.test(t.id)
  );
}
async function branch(ctx: Access, t: Target): Promise<Tree | null> {
  if (!valid(t)) return null;
  return panel(ctx, { view: "branch", kind: t.kind, id: t.id });
}
export async function readBranch(t: Target): Promise<Tree | null> {
  const ctx = await access();
  return ctx ? branch(ctx, t) : null;
}
function pending(ctx: Access, id: string) {
  return pendingOperation({
    p_user: ctx.session.user.id,
    p_session: ctx.session.sessionId,
    p_admin: null,
    p_id: id,
    p_kind: "community.moderate",
  });
}
export async function beginModeration(d: Decision): Promise<Preparation> {
  await assertAdminOrigin();
  const ctx = await access();
  if (!ctx)
    return failure("Verifica tu acceso administrativo y tu sesión personal.");
  const reason = typeof d?.reason === "string" ? d.reason.trim() : "";
  if (
    !valid(d) ||
    !["one", "all", "some"].includes(d.scope) ||
    reason.length < 5 ||
    reason.length > 500 ||
    typeof d.serious !== "boolean" ||
    !Array.isArray(d.selected)
  )
    return failure("Revisa el motivo y la selección.");
  const tree = await branch(ctx, d);
  if (!tree || tree.version !== d.version)
    return failure("La conversación cambió. Vuelve a abrirla.");
  const [root, ...replies] = tree.rows;
  const selected = d.scope === "some" ? [...new Set(d.selected)] : [];
  const ids = new Set(replies.map((r) => r.id));
  if (
    d.scope === "some" &&
    (!selected.length || selected.some((id) => !ids.has(id)))
  )
    return failure("Selecciona respuestas válidas.");
  const count = d.scope === "all" ? tree.rows.length : 1 + selected.length;
  // ms_moderation_commit consume el formato original con los campos en la raíz.
  const payload = {
    admin: ctx.admin,
    reason,
    scope: d.scope,
    selected,
    serious: d.serious,
    kind: d.kind,
    id: d.id,
    version: tree.version,
    data: { moderatorSession: ctx.moderatorSession },
    adminSession: null,
    revision: tree.version,
  };
  const op = bindOperation({
    userId: ctx.session.user.id,
    sessionId: ctx.session.sessionId,
    operation: "community.moderate",
    payload,
  });
  const { data, error } = await createAdminDb().rpc(
    "biometric_operation_start",
    {
      p_id: op.id,
      p_user_id: op.userId,
      p_session_id: op.sessionId,
      p_operation: op.operation,
      p_payload: op.payload,
      p_nonce: op.nonce,
      p_challenge: op.challenge,
    },
  );
  if (error || data !== true)
    return failure("No se pudo iniciar la autorización.");
  const row = await pending(ctx, op.id);
  if (!row.ok) return row;
  const scope = {
    one: "Solo el principal",
    all: "Toda la rama",
    some: "Selección manual",
  }[d.scope];
  return operationOptions(op.id, row, [
    "Confirmar eliminación",
    root.name,
    root.body.slice(0, 100),
    `${count} · ${scope}`,
    reason,
    d.serious ? root.next : "Sin falta grave",
  ]);
}

export async function finishModeration(proof: Assertion): Promise<Completion> {
  await assertAdminOrigin();
  const ctx = await access();
  if (!ctx || typeof proof?.id !== "string") return failure("Sesión inválida.");
  const row = await pending(ctx, proof.id);
  if (!row.ok) return row;
  if (row.payload.data?.moderatorSession !== ctx.moderatorSession)
    return failure("Cambió la sesión administrativa.");
  const counter = await verifyAssertion(proof, row, ctx.session.user.id);
  if (counter === null) {
    await cancelOperation(proof.id, "denied");
    return failure("No se pudo verificar tu identidad.");
  }
  const current = await access();
  if (
    current?.moderatorSession !== ctx.moderatorSession ||
    current.session.sessionId !== ctx.session.sessionId
  )
    return failure("La sesión cambió. Vuelve a confirmar.");
  const { data, error } = await createAdminDb().rpc("ms_moderation_commit", {
    p_admin: ctx.admin,
    p_id: proof.id,
    p_user_id: ctx.session.user.id,
    p_session_id: ctx.session.sessionId,
    p_operation: "community.moderate",
    p_challenge: row.challenge,
    p_credential_id: row.credential,
    p_previous_counter: Number(row.counter),
    p_new_counter: counter,
  });
  if (error || !data?.ok)
    return failure(
      "No se aplicó la decisión. Actualiza el contenido y vuelve a confirmar.",
    );
  return { ok: true, value: null, message: "Eliminación registrada." };
}
