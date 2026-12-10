"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/features/auth/components/LogoutButton";

export default function PanelNavigation({ role }) {
  const pathname = usePathname() ?? "";
  const onLots = pathname.startsWith("/panel/lotes");
  const onSales = pathname.startsWith("/panel/ventas");

  return (
    <nav aria-label="Navegación del panel" className="flex flex-wrap items-center gap-2">
      <Link
        aria-current={onLots ? "page" : undefined}
        className={navigationClass(onLots)}
        href="/panel/lotes"
      >
        Lotes
      </Link>
      {role === "owner" ? (
        <Link
          aria-current={onSales ? "page" : undefined}
          className={navigationClass(onSales)}
          href="/panel/ventas"
        >
          Ventas
        </Link>
      ) : null}
      <span className="mx-1 hidden h-7 w-px bg-white/25 sm:block" />
      <a
        className="rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        href="/"
        rel="noreferrer"
        target="_blank"
      >
        Ver portal público ↗
      </a>
      <LogoutButton />
    </nav>
  );
}

function navigationClass(active) {
  return `rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
    active
      ? "bg-white text-emerald-950 shadow-sm"
      : "text-white/85 hover:bg-white/10 hover:text-white"
  }`;
}
