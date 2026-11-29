
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  onBack: () => void;
};

export default function SessionExpired({ onBack }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoading(true);
    setError("");

    try {
      const supabase = createSupabaseBrowserClient();

      const { error } = await supabase.auth.signOut();

      if (error) {
        setError("No se pudo cerrar la sesión.");
        return;
      }

      onBack();
      router.replace("/login?mode=signedout");
      router.refresh();

    } catch {
      setError("Ocurrió un error al cerrar sesión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">

      <h2 className="text-2xl font-semibold tracking-tight">
        Cerrar sesión
      </h2>

      <p className="text-sm leading-6 text-[var(--auth-muted)]">
        ¿Deseas finalizar tu sesión y salir de tu cuenta?
      </p>

      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="auth-button"
      >
        {loading ? "Cerrando sesión..." : "Sí, cerrar sesión"}
      </button>

      <p className="text-center text-sm text-[var(--auth-muted)]">
        <button type="button" onClick={onBack} className="auth-back min-h-11 px-3 text-sm">
          Cancelar
        </button>
      </p>

    </div>
  );
}