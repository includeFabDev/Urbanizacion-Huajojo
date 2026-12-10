import { redirect } from "next/navigation";
import AdminLotes from "@/features/lotes/components/AdminLotes";
import TopografoLotes from "@/features/lotes/components/TopografoLotes";
import UrbanizacionPlanosManager from "@/features/lotes/components/UrbanizacionPlanosManager";
import { getLotPanelPageAccess } from "@/server/auth/page-access";

export default async function AdminLotesPage() {
  const access = await getLotPanelPageAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "forbidden") redirect("/");

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="space-y-8">
        <UrbanizacionPlanosManager />
        {access.role === "owner" ? <AdminLotes /> : <TopografoLotes />}
      </div>
    </main>
  );
}
