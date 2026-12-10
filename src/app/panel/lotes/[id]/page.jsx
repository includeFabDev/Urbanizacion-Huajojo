import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import AdminLoteDetail from "@/features/lotes/components/AdminLoteDetail";
import { getLotPanelPageAccess } from "@/server/auth/page-access";

export default async function AdminLotePage({ params }) {
  const access = await getLotPanelPageAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "forbidden") redirect("/panel/lotes");

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
      <Link className="text-sm font-semibold text-emerald-800" href="/panel/lotes">← Volver a lotes</Link>
      <Suspense fallback={<p className="mt-5 text-slate-600" role="status">Cargando lote…</p>}>
        {params.then(({ id }) => <div className="mt-5"><AdminLoteDetail loteId={id} role={access.role} /></div>)}
      </Suspense>
    </main>
  );
}
