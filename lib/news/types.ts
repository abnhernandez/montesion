export type News = {
  id: string
  title: string
  slug: string
  description: string | null
  content: string | null

  image_url: string | null
  image_alt: string | null

  category: string

  is_published: boolean
  is_featured: boolean

  published_at: string | null
  created_at: string
  updated_at: string
}