import "server-only"

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function readId(form: FormData, name: string) {
  const id = String(form.get(name) ?? "")
  if (!uuid.test(id)) throw new Error("Identificador inválido.")
  return id
}

export function areaInput(kind: string, form: FormData) {
  if (kind === "admin.accept") return { id: readId(form, "transfer_id") }
  if (kind === "admin.transfer") return { id: readId(form, "area_id"), target: readId(form, "nuevo_user_id") }
  if (kind !== "admin.area") throw new Error("Operación inválida.")
  const nombre = String(form.get("nombre") ?? "").trim()
  const code = String(form.get("codigo") ?? "").trim().toLowerCase()
  if (nombre.length < 3 || nombre.length > 100 || !/^[a-z0-9_-]{3,50}$/.test(code))
    throw new Error("Nombre o código inválidos.")
  return { nombre, code }
}
