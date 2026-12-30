
"use client";

import MonteSionLogo from "./MonteSionLogo";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { label: "INICIO", href: "/" },
  { label: "COMUNIDAD", href: "/comunidad" },
  { label: "EVENTOS", href: "/eventos" },
  { label: "PODCAST", href: "/podcast" },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="w-full bg-black">
      <nav className="relative mx-auto flex h-[140px] max-w-[1140px] flex-col items-center justify-center gap-3 px-3 md:flex-row md:justify-start md:px-5">
        {/* Logo */}
        <Link href="/" aria-label="Monte Sion Atzompa" className="relative z-10 shrink-0">
          <MonteSionLogo size={76} className="h-[76px] w-[76px] object-contain" />
        </Link>

        {/* Navegación */}
        <div className="flex w-full items-center justify-evenly gap-2 md:absolute md:left-1/2 md:w-auto md:-translate-x-1/2 md:gap-8 lg:gap-14">
          {links.map((link) => {
            const active = pathname === link.href;

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`py-2 text-[clamp(11px,3vw,16px)] font-normal tracking-wide transition-colors duration-200 md:text-[18px] lg:text-[21px] ${
                  active
                    ? "text-[#F5B52E]"
                    : "text-white hover:text-[#F5B52E]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
