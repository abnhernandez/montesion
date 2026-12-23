import { Suspense } from "react"
import type { Metadata } from "next"

import { NewsHeader } from "@/components/news-header"
import { NewsSection } from "@/components/news-section"
import { NewsSkeleton } from "@/components/news-skeleton"

export const metadata: Metadata = {
  title: "Noticias | Monte Sion",
  description:
    "Descubre las últimas noticias, eventos y publicaciones de nuestra comunidad Monte Sion.",
}

export default function NoticiasPage() {
  return (
    <main className="min-h-dvh">
      <NewsHeader
        communityName="Monte Sion"
        appHref="/app"
      />

      <Suspense fallback={<NewsSkeleton />}>
        <NewsSection />
      </Suspense>
    </main>
  )
}