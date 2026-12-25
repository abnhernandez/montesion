"use client"

import AdminConfirmButton from "./admin-confirm-button"
import { useState } from "react"
import { preparePersonal, finishPersonal } from "@/lib/profile-actions"
import BiometricConfirmButton from "./biometric-confirm-button"

export type Registration = { id: string; kind: "camp" | "velada"; title: string; reference: string }

type Props = { name: string } & (
  { admin: { username: string; email: string | null } } |
  { confirmed: boolean; registrations: Registration[] }
)

export default function PersonalOperations(props: Props) {
  if (!("admin" in props)) return <MemberOperations {...props} />
  const input = "mt-2 block w-full rounded-xl border border-zinc-300 bg-transparent p-3 dark:border-zinc-700"
  return <form className="mt-5 space-y-4 rounded-3xl bg-white p-5 dark:bg-zinc-900" onSubmit={e => e.preventDefault()}>
    <label className="block text-sm">Nombre del perfil
      <input className={input} name="nombre" defaultValue={props.name} minLength={2} maxLength={120} required />
    </label>
    <input type="hidden" name="username" value={props.admin.username} />
    <label className="block text-sm">Correo electrónico opcional
      <input className={input} name="email" type="email" defaultValue={props.admin.email ?? ""} maxLength={254} />
    </label>
    <AdminConfirmButton operation="admin.profile" label="Guardar y confirmar datos" />
  </form>
}

function MemberOperations({ name, confirmed, registrations }: {
  name: string; confirmed: boolean; registrations: Registration[]
}) {
  const [value, setValue] = useState(name)
  const kind = name === value ? "profile.confirm" : "profile.update"
  return <div className="mt-5 space-y-4 rounded-3xl bg-white p-5 dark:bg-zinc-900">
    <label className="block text-sm">Nombre del perfil
      <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} autoComplete="name"
        className="mt-2 block w-full rounded-xl border border-zinc-300 bg-transparent p-3 dark:border-zinc-700" />
    </label>
    {confirmed && <p className="text-sm text-emerald-700 dark:text-emerald-400">Datos actuales confirmados</p>}
    <BiometricConfirmButton label={kind === "profile.confirm" ? "Confirmar mis datos" : "Guardar y confirmar nombre"}
      prepare={() => preparePersonal(kind, value)} finish={(proof) => finishPersonal(kind, proof)} />
    {registrations.map((registration) => {
      const cancel = registration.kind === "camp" ? "camp.cancel" : "velada.cancel"
      return <div key={registration.id} className="space-y-3 border-t border-zinc-300 pt-4 dark:border-zinc-700">
        <p className="text-sm">{registration.title} · {registration.reference}</p>
        <BiometricConfirmButton label="Cancelar inscripción" prepare={() => preparePersonal(cancel, registration.id)}
          finish={(proof) => finishPersonal(cancel, proof)} />
      </div>
    })}
  </div>
}
