import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAnyRole } from "@/server/auth/roles";

export async function getOwnerPageAccess() {
  const access = await getRolePageAccess(["owner"]);
  return {
    ...access,
    status: access.status === "authorized" ? "owner" : access.status,
  };
}

export async function getLotPanelPageAccess() {
  return getRolePageAccess(["owner", "topografo"]);
}

async function getRolePageAccess(allowedRoles) {
  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { status: "unauthenticated" };
  }

  const { data: role, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (roleError) return { status: "unavailable" };
  if (!hasAnyRole(role?.role, allowedRoles)) return { status: "forbidden" };
  return { status: "authorized", role: role.role, user: userData.user };
}
