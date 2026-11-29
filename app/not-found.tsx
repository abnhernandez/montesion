import React from "react";

interface NotFoundPageProps {
  homeHref?: string;
}

export default function NotFoundPage({ homeHref = "/" }: NotFoundPageProps) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-100 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-indigo-400">
        Error 404
      </p>
      <h1 className="mt-2 text-5xl sm:text-6xl font-bold tracking-tight">
        Página no encontrada
      </h1>
      <p className="mt-4 max-w-md text-slate-400">
        La ruta que intentas visitar no existe o fue movida a otra dirección.
      </p>
      <a
        href={homeHref}
        className="mt-8 inline-flex items-center justify-center rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-950"
      >
        Volver al inicio
      </a>
    </main>
  );
}
