import Image from "next/image"
import Link from "next/link"

import {
  ArrowUpRight,
  ImageIcon,
} from "lucide-react"

import type { News } from "@/lib/news/types"

type NewsCardProps = {
  news: News
}

export function NewsCard({ news }: NewsCardProps) {
  return (
    <article className="group relative min-w-0">
      <Link
        href={`/noticias/${encodeURIComponent(news.slug)}`}
        aria-label={`Leer: ${news.title}`}
        className="relative isolate block aspect-[4/5] overflow-hidden rounded-[2rem] bg-[#ded7cb] outline-none focus-visible:ring-2 focus-visible:ring-[#15120f] focus-visible:ring-offset-4 sm:rounded-[2.25rem]"
      >
        {/* Imagen dinámica desde Supabase */}
        {news.image_url ? (
          <Image
            src={news.image_url}
            alt=""
            fill
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045] motion-reduce:transition-none motion-reduce:transform-none"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <ImageIcon
              size={40}
              strokeWidth={1}
              className="text-[#15120f]/25"
              aria-hidden="true"
            />
          </div>
        )}

        {/* Contraste sobre la imagen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/75 via-black/5 to-black/10"
        />

        {/* Categoría flotante */}
        {news.category && (
          <div className="absolute inset-x-4 top-4 flex items-center justify-between">
            <span className="rounded-full border border-white/30 bg-black/30 px-4 py-2 text-[11px] font-medium text-white backdrop-blur-xl">
              {news.category}
            </span>
          </div>
        )}

        {/* Floating Glass Panel */}
        <div className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4">
          <div className="relative overflow-hidden rounded-[1.5rem] border border-white/20 bg-black/35 p-4 text-white backdrop-blur-2xl transition-colors duration-500 group-hover:bg-black/45 sm:p-5">

            {/* Reflejo superior del cristal */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-white/50 to-transparent"
            />

            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-xl font-medium leading-tight tracking-[-0.045em] sm:text-2xl">
                  {news.title}
                </h3>

                {news.description && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/80 sm:text-sm">
                    {news.description}
                  </p>
                )}
              </div>

              {/* Acción circular */}
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition-all duration-300 group-hover:border-white group-hover:bg-white group-hover:text-[#15120f] motion-reduce:transition-none sm:size-12">
                <ArrowUpRight
                  size={20}
                  strokeWidth={1.7}
                  aria-hidden="true"
                  className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
                />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  )
}