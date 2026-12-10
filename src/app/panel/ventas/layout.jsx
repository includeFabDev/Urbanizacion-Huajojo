import { redirect } from "next/navigation";
import { getOwnerPageAccess } from "@/server/auth/page-access";

export default async function OwnerSalesLayout({ children }) {
  const access = await getOwnerPageAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status !== "owner") redirect("/panel/lotes");
  return children;
}
