"use client"

import {
  useDeferredValue,
  useMemo,
  useState,
} from "react"

import {
  Search,
  SearchX,
  X,
} from "lucide-react"

import { NewsCard } from "@/components/news-card"
import type { News } from "@/lib/news/types"

type NewsFeedProps = {
  news: News[]
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim()
}

export function NewsFeed({ news }: NewsFeedProps) {
  const [activeCategory, setActiveCategory] =
    useState<string | null>(null)

  const [search, setSearch] = useState("")
  const deferredSearch = useDeferredValue(search)

  // Categorías obtenidas de Supabase.
  const categories = useMemo(() => {
    const values = news
      .map((item) => item.category)
      .filter((value): value is string => Boolean(value))

    return Array.from(new Set(values)).sort((a, b) =>
      a.localeCompare(b, "es")
    )
  }, [news])

  // Filtrado local sin nuevas peticiones.
  const filteredNews = useMemo(() => {
    const query = normalizeText(deferredSearch)

    return news.filter((item) => {
      const matchesCategory =
        activeCategory === null ||
        item.category === activeCategory

      const searchableContent = normalizeText(
        [
          item.title,
          item.description,
          item.category,
        ]
          .filter(Boolean)
          .join(" ")
      )

      const matchesSearch =
        !query || searchableContent.includes(query)

      return matchesCategory && matchesSearch
    })
  }, [news, activeCategory, deferredSearch])

  function resetFilters() {
    setActiveCategory(null)
    setSearch("")
  }

  return (
    <div className="space-y-8 sm:space-y-10">

      {/* Encabezado del feed */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2.5">
            <span className="size-1.5 rounded-full" />

            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#15120f]/55">
              Nuestra comunidad
            </span>
          </div>

          <h2 className="text-4xl font-medium leading-none tracking-[-0.065em] sm:text-5xl">
            Descubre
            <span className="text-[#b5a48c]">.</span>
          </h2>
        </div>

        {/* Buscador Glass */}
        <div className="group relative flex h-12 w-full items-center gap-3 rounded-full px-4 backdrop-blur-xl transition-colors focus-within:border-[#b5a48c] sm:w-72">
          <Search
            size={18}
            strokeWidth={1.7}
            className="shrink-0 text-[#15120f]/50"
            aria-hidden="true"
          />

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Buscar publicaciones..."
            aria-label="Buscar publicaciones"
            className="min-w-0 flex-1 text-sm outline-none placeholder:text-[#15120f]/40 [&::-webkit-search-cancel-button]:hidden"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpiar búsqueda"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-black/5 transition-colors hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-[#15120f]"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Navegación de categorías */}
      <div className="sticky top-[var(--news-sticky-top,1rem)] z-20">
        <div className="relative rounded-full border border-white/80 bg-[#f4f0e8]/85 p-1.5 shadow-[0_4px_24px_rgba(21,18,15,0.04)] backdrop-blur-2xl">

          <nav
            aria-label="Categorías de noticias"
            className="flex items-center gap-1 overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              aria-pressed={activeCategory === null}
              onClick={() => setActiveCategory(null)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-6 text-sm font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#b5a48c] ${
                activeCategory === null
                  ? "bg-[#15120f] text-[#f4f0e8]"
                  : "text-[#15120f]/65 hover:bg-white/60 hover:text-[#15120f]"
              }`}
            >
              Para ti
            </button>

            {categories.map((category) => {
              const isActive =
                activeCategory === category

              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    setActiveCategory(category)
                  }
                  className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-6 text-sm font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#b5a48c] ${
                    isActive
                      ? "bg-[#15120f] text-[#f4f0e8]"
                      : "text-[#15120f]/65 hover:bg-white/60 hover:text-[#15120f]"
                  }`}
                >
                  {category}
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Resultados */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="flex items-center justify-between gap-4"
      >
        <p className="text-xs font-medium text-[#15120f]/50">
          {filteredNews.length}{" "}
          {filteredNews.length === 1
            ? "publicación"
            : "publicaciones"}
        </p>

        {(activeCategory !== null || search) && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-[#15120f]/60 underline-offset-4 hover:text-[#15120f] hover:underline"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Feed visual */}
      {filteredNews.length > 0 ? (
        <div
          className={`grid grid-cols-1 gap-4 transition-opacity duration-200 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 ${
            search !== deferredSearch
              ? "opacity-70"
              : "opacity-100"
          }`}
        >
          {filteredNews.map((item) => (
            <NewsCard
              key={item.id}
              news={item}
            />
          ))}
        </div>
      ) : (
        <div className="flex min-h-80 flex-col items-center justify-center rounded-[2rem] border border-white/80 bg-white/30 px-6 text-center backdrop-blur-xl">
          <div className="mb-6 flex size-16 items-center justify-center rounded-full border border-white bg-white/60">
            <SearchX
              size={26}
              strokeWidth={1.4}
              className="text-[#15120f]/60"
              aria-hidden="true"
            />
          </div>

          <h3 className="text-2xl font-medium tracking-[-0.04em]">
            {news.length === 0
              ? "Muy pronto, nuevas historias."
              : "No encontramos publicaciones."}
          </h3>

          <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#15120f]/55">
            {news.length === 0
              ? "Estamos preparando contenido para nuestra comunidad."
              : "Prueba otra búsqueda o explora una categoría diferente."}
          </p>

          {news.length > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 rounded-full bg-[#15120f] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#30271f]"
            >
              Explorar publicaciones
            </button>
          )}
        </div>
      )}
    </div>
  )
}