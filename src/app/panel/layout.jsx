import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import LogoutButton from "@/features/auth/components/LogoutButton";
import PanelNavigation from "@/features/auth/components/PanelNavigation";
import { getLotPanelPageAccess } from "@/server/auth/page-access";

export default function PanelLayout({ children }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl px-6 py-16" role="status">Verificando acceso…</main>}>
      <OwnerPanel>{children}</OwnerPanel>
    </Suspense>
  );
}

async function OwnerPanel({ children }) {
  await connection();
  const access = await getLotPanelPageAccess();
  if (access.status === "unauthenticated") redirect("/login");

  if (access.status !== "authorized") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16">
        <h1 className="text-2xl font-bold text-slate-900">Acceso restringido</h1>
        <p className="mt-3 text-slate-600">
          {access.status === "forbidden"
            ? "Tu cuenta no tiene asignado un rol autorizado para el panel."
            : "No fue posible verificar tu rol. Intenta nuevamente más tarde."}
        </p>
        <div className="mt-6">
          <LogoutButton />
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-emerald-950/20 bg-[#14532D] text-white shadow-lg shadow-emerald-950/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <Link className="flex items-center gap-3 self-start rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" href="/panel/lotes">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12 ring-1 ring-white/20">
              <svg className="size-6" fill="none" viewBox="0 0 24 24">
                <path d="M3 10.5 12 4l9 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-9Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
                <path d="M9 21v-7h6v7M7 10h.01M17 10h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
              </svg>
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-bold tracking-tight sm:text-base">Urbanización Huajojó</span>
              <span className="mt-0.5 w-fit rounded-full bg-white/12 px-2 py-0.5 text-[0.68rem] font-semibold text-emerald-50 ring-1 ring-white/15">
                {access.role === "owner" ? "Propietario" : "Topógrafo"}
              </span>
            </span>
          </Link>
          <PanelNavigation role={access.role} />
        </div>
      </header>
      {children}
    </div>
  );
}
