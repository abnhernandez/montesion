
import { Suspense, type ReactNode } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"

import {
  ArrowLeft,
  UserRound,
  Mail,
  ShieldCheck,
  CalendarDays,
  LogOut,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react"

import { createSupabaseServerClient } from "@/lib/supabase/server"
import FingerprintButton from "@/components/fingerprint"
import { signOut } from "@/lib/profile-actions"

/* =====================================================
   PAGE
===================================================== */

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  )
}

/* =====================================================
   DYNAMIC PROFILE
===================================================== */

async function ProfileContent() {
  // Evita ejecutar Supabase durante el prerenderizado.
  await connection()

  const supabase = await createSupabaseServerClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/login")
  }

  const email = user.email ?? "Sin correo electrónico"

  const name = String(
    user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split("@")[0] ||
      "Usuario",
  )

  const initial = name.trim().charAt(0).toUpperCase()

  const registrationDate = new Date(user.created_at)

  const createdAt = Number.isNaN(registrationDate.getTime())
    ? "No disponible"
    : new Intl.DateTimeFormat("es-MX", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/Mexico_City",
      }).format(registrationDate)

  return (
    <main className="min-h-dvh bg-[#f7f8fa] text-zinc-950 dark:bg-[#09090b] dark:text-white">
      <div className="mx-auto w-full max-w-xl px-5 pb-16 pt-6 sm:px-8 sm:pt-10">

        {/* NAVIGATION */}

        <header className="flex items-center gap-4">
          <Link
            href="/"
            aria-label="Volver al inicio"
            className="flex size-11 items-center justify-center rounded-full transition-colors hover:bg-black/5 active:scale-95 dark:hover:bg-white/10"
          >
            <ArrowLeft size={22} strokeWidth={1.8} />
          </Link>

          <h1 className="text-lg font-semibold tracking-tight">
            Mi cuenta
          </h1>
        </header>

        {/* IDENTITY */}

        <section className="flex flex-col items-center py-12">

          <div className="relative">
            <div className="flex size-24 select-none items-center justify-center rounded-full bg-linear-to-br from-blue-100 to-indigo-200 text-4xl font-medium text-blue-700 ring-4 ring-white dark:from-blue-950 dark:to-indigo-900 dark:text-blue-200 dark:ring-zinc-900">
              {initial || <UserRound size={38} />}
            </div>

            <div className="absolute bottom-0 right-0 flex size-7 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-[#f7f8fa] dark:ring-[#09090b]">
              <ShieldCheck size={15} strokeWidth={2} />
            </div>
          </div>

          <h2 className="mt-5 max-w-full break-words text-center text-[28px] font-semibold tracking-tight">
            {name}
          </h2>

          <p className="mt-1 max-w-full break-all text-center text-sm text-zinc-500 dark:text-zinc-400">
            {email}
          </p>

          <div className="mt-4 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Sesión activa
          </div>

        </section>

        {/* PERSONAL INFORMATION */}

        <section aria-labelledby="personal-information">

          <SectionTitle id="personal-information">
            Información personal
          </SectionTitle>

          <ProfileGroup>

            <ProfileItem
              icon={<UserRound size={20} strokeWidth={1.7} />}
              title="Nombre"
              description={name}
            />

            <ProfileItem
              icon={<Mail size={20} strokeWidth={1.7} />}
              title="Correo electrónico"
              description={email}
            />

            <ProfileItem
              icon={<CalendarDays size={20} strokeWidth={1.7} />}
              title="Miembro desde"
              description={createdAt}
            />

          </ProfileGroup>

        </section>

        {/* SECURITY */}

        <section
          aria-labelledby="security"
          className="mt-8"
        >

          <SectionTitle id="security">
            Seguridad y acceso
          </SectionTitle>

          <ProfileGroup>

            {/* BIOMETRIC REGISTRATION */}

            <div className="flex min-h-[84px] items-center gap-4 px-5 py-5">

              <div className="min-w-0 flex-1">

                <p className="text-sm font-medium">
                  Acceso biométrico
                </p>

                <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Vincula la seguridad de tu dispositivo.
                </p>

              </div>

              <FingerprintButton
                size={26}
                className="size-12 shrink-0"
              />

            </div>

            {/* ACCOUNT STATUS */}

            <ProfileItem
              icon={<ShieldCheck size={20} strokeWidth={1.7} />}
              title="Estado de la cuenta"
              description="Sesión autenticada"
              accessory={
                <CheckCircle2
                  size={19}
                  className="text-emerald-500"
                />
              }
            />

          </ProfileGroup>

          {/* PRIVACY */}

          <div className="mt-4 flex items-start gap-2 px-3">

            <LockKeyhole
              size={13}
              className="mt-0.5 shrink-0 text-zinc-400"
            />

            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Tus datos biométricos permanecen protegidos
              por tu dispositivo. Nuestros servidores no
              reciben ni almacenan tu huella digital.
            </p>

          </div>

        </section>

        {/* SIGN OUT */}

        <form action={signOut} className="mt-10">

          <button
            type="submit"
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-[22px] border border-red-500/10 bg-red-500/5 text-sm font-medium text-red-600 transition-all hover:bg-red-500/10 active:scale-[0.98] dark:text-red-400"
          >
            <LogOut size={18} strokeWidth={1.8} />
            Cerrar sesión
          </button>

        </form>

        {/* FOOTER */}

        <footer className="mt-10 text-center">
          <p className="text-[11px] tracking-wide text-zinc-400">
            Privacidad · Identidad · Seguridad
          </p>
        </footer>

      </div>
    </main>
  )
}

/* =====================================================
   SECTION TITLE
===================================================== */

function SectionTitle({
  id,
  children,
}: {
  id: string
  children: ReactNode
}) {
  return (
    <h3
      id={id}
      className="mb-3 px-3 text-xs font-medium text-zinc-500 dark:text-zinc-400"
    >
      {children}
    </h3>
  )
}

/* =====================================================
   PROFILE GROUP
===================================================== */

function ProfileGroup({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="divide-y divide-zinc-100 overflow-hidden rounded-[28px] border border-black/5 bg-white dark:divide-white/5 dark:border-white/5 dark:bg-[#151517]">
      {children}
    </div>
  )
}

/* =====================================================
   PROFILE ITEM
===================================================== */

type ProfileItemProps = {
  icon: ReactNode
  title: string
  description: string
  accessory?: ReactNode
}

function ProfileItem({
  icon,
  title,
  description,
  accessory,
}: ProfileItemProps) {
  return (
    <div className="flex min-h-[76px] items-center gap-4 px-5 py-4">

      <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-600 dark:bg-white/5 dark:text-zinc-400">
        {icon}
      </div>

      <div className="min-w-0 flex-1">

        <p className="text-sm font-medium">
          {title}
        </p>

        <p className="mt-1 break-words text-xs text-zinc-500 dark:text-zinc-400">
          {description}
        </p>

      </div>

      {accessory && (
        <div className="shrink-0">
          {accessory}
        </div>
      )}

    </div>
  )
}

/* =====================================================
   SKELETON
===================================================== */

function ProfileSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Cargando perfil"
      className="min-h-dvh bg-[#f7f8fa] dark:bg-[#09090b]"
    >

      <div className="mx-auto w-full max-w-xl px-5 pb-16 pt-6 motion-safe:animate-pulse sm:px-8 sm:pt-10">

        {/* NAVIGATION */}

        <div className="flex items-center gap-4">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-lg" />
        </div>

        {/* IDENTITY */}

        <div className="flex flex-col items-center py-12">

          <Skeleton className="size-24 rounded-full" />

          <Skeleton className="mt-5 h-7 w-44 rounded-lg" />

          <Skeleton className="mt-3 h-4 w-52 rounded-lg" />

          <Skeleton className="mt-4 h-3 w-20 rounded-lg" />

        </div>

        {/* PERSONAL INFORMATION */}

        <Skeleton className="mb-3 ml-3 h-3 w-32 rounded" />

        <ProfileGroup>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </ProfileGroup>

        {/* SECURITY */}

        <section className="mt-8">

          <Skeleton className="mb-3 ml-3 h-3 w-32 rounded" />

          <ProfileGroup>

            <div className="flex min-h-[84px] items-center gap-4 px-5 py-5">

              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-32 rounded" />
                <Skeleton className="h-3 w-full max-w-48 rounded" />
              </div>

              <Skeleton className="size-12 shrink-0 rounded-full" />

            </div>

            <SkeletonRow />

          </ProfileGroup>

          <div className="mt-4 space-y-2 px-3">
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-3/4 rounded" />
          </div>

        </section>

        {/* SIGN OUT */}

        <Skeleton className="mt-10 h-14 w-full rounded-[22px]" />

        <div className="mt-10 flex justify-center">
          <Skeleton className="h-3 w-44 rounded" />
        </div>

      </div>

    </main>
  )
}

function SkeletonRow() {
  return (
    <div className="flex min-h-[76px] items-center gap-4 px-5 py-4">

      <Skeleton className="size-10 shrink-0 rounded-2xl" />

      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-28 rounded" />
        <Skeleton className="h-3 w-full max-w-40 rounded" />
      </div>

    </div>
  )
}

function Skeleton({
  className = "",
}: {
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={`bg-zinc-200 dark:bg-zinc-800 ${className}`}
    />
  )
}