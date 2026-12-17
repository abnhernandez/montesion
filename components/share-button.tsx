 "use client";

import { Share2 } from "lucide-react";

export default function ShareButton() {
  async function sharePage() {
    const shareData = {
      title: "Velada Juvenil 2026 — Monte Sion",
      text: "Sábado 26 de diciembre desde las 9:00 PM. ¡Entrada libre!",
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // El usuario pudo cancelar el diálogo de compartir.
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      window.alert("¡Enlace copiado! Compártelo con tus amigos.");
    } catch {
      window.prompt("Copia el enlace de esta página:", window.location.href);
    }
  }

  return (
    <button
      type="button"
      onClick={sharePage}
      className="inline-flex items-center justify-center rounded-full border border-white/25 px-7 py-4 text-xs font-black tracking-[0.15em] text-white transition hover:bg-white/10"
    >
      COMPARTIR PÁGINA <Share2 className="ml-2 h-4 w-4" />
    </button>
  );
}