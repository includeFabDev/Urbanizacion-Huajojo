import "server-only";

const PLAN_FIELDS = "id,urbanizacion_id,tipo,titulo,lamina,storage_path,public_url,updated_at";

export async function listUrbanizacionPlanos(supabase) {
  const { data, error } = await supabase.rpc("public_urbanizacion_planos");
  return { data, error };
}

export async function getPlanManagerUrbanizacionId(supabase) {
  const { data, error } = await supabase.rpc("plan_manager_urbanizacion_id");
  return { data, error };
}

export async function getUrbanizacionPlano(supabase, urbanizationId, type) {
  const { data, error } = await supabase
    .from("urbanizacion_planos")
    .select("storage_path")
    .eq("urbanizacion_id", urbanizationId)
    .eq("tipo", type)
    .maybeSingle();
  return { data, error };
}

export async function upsertUrbanizacionPlano(supabase, plan) {
  const { data, error } = await supabase
    .from("urbanizacion_planos")
    .upsert(plan, { onConflict: "urbanizacion_id,tipo" })
    .select(PLAN_FIELDS)
    .single();
  return { data, error };
}
