import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import LogoutButton from "@/features/auth/components/LogoutButton";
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
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Link className="font-bold tracking-tight text-slate-900" href="/panel/lotes">
            {access.role === "owner" ? "Panel del propietario" : "Panel de topografía"}
          </Link>
          <nav aria-label="Navegación del panel" className="flex flex-wrap items-center gap-2 sm:gap-4">
            <Link className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-soft hover:text-brand" href="/panel/lotes">
              Lotes
            </Link>
            {access.role === "owner" ? (
              <Link className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-soft hover:text-brand" href="/panel/ventas">
                Ventas
              </Link>
            ) : null}
            <LogoutButton />
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
