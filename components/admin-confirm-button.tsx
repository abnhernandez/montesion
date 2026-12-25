"use client"

import { useRef } from "react"
import type { AdminKind } from "@/lib/biometric/operation-types"
import { prepareAdmin, finishAdmin, cancelAdminOperation } from "@/lib/biometric/admin-actions"
import BiometricConfirmButton from "./biometric-confirm-button"

type Props = {
  operation: AdminKind
  label: string
  className?: string
  data?: Record<string, string>
  onBusy?: (busy: boolean) => void
  onSuccess?: (temporary: string | null, message: string) => void
}

export default function AdminConfirmButton({ operation, label, data, className, onBusy, onSuccess }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const form = () => container.current?.closest("form")
  return <div ref={container}>
    <BiometricConfirmButton label={label}
      className={className ?? "bg-[#F5BE52] text-black hover:bg-[#FFD277]"}
      onBusy={onBusy}
      cancelProof={cancelAdminOperation}
      prepare={async () => {
        const element = form()
        const standalone = operation.endsWith(".delete") || operation === "admin.review.visibility" || operation === "admin.enroll" || operation === "admin.revoke"
        if (!standalone && !element?.reportValidity()) return { ok: false, message: "Completa los campos obligatorios." }
        const values = new FormData(standalone ? undefined : element ?? undefined)
        for (const [key, value] of Object.entries(data ?? {})) values.set(key, value)
        return prepareAdmin(operation, values)
      }}
      finish={(proof) => finishAdmin(operation, proof)}
      onSuccess={(value, message) => {
        if (["admin.password","admin.create","admin.area","admin.link"].includes(operation)) form()?.reset()
        if (operation === "admin.password") window.location.replace("/login/admin")
        onSuccess?.(value, message)
      }}
    />
  </div>
}
