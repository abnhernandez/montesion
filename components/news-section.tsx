import { CloudOff } from "lucide-react"

import { getPublishedNews } from "@/lib/news/queries"
import { NewsFeed } from "./news-feed"

export async function NewsSection() {
  const news = await getPublishedNews().catch(() => null)
  if (news) {

    return (
      <section
        aria-label="Publicaciones de Monte Sion"
        className="relative"
      >
        <div className="mx-auto max-w-7xl px-5 pb-24 pt-8 sm:px-10 sm:pb-28 lg:px-12">
          <NewsFeed news={news} />
        </div>
      </section>
    )
  } else {
    return (
      <section className="px-6 py-20">
        <div
          role="status"
          className="mx-auto flex max-w-lg flex-col items-center rounded-[2rem] p-10 text-center backdrop-blur-xl"
        >
          <CloudOff
            size={32}
            strokeWidth={1.5}
            className="mb-5 text-[#15120f]/45"
            aria-hidden="true"
          />

          <h2 className="text-2xl font-medium tracking-tight">
            No pudimos cargar las noticias.
          </h2>

          <p className="mt-3 text-sm leading-relaxed text-[#15120f]/60">
            Intenta volver a cargar la página en unos momentos.
          </p>
        </div>
      </section>
    )
  }
}
