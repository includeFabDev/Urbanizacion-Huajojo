import "server-only";

export async function updateActiveUrbanizationLegalData(supabase, fields) {
  const { data: rows, error: lookupError } = await supabase
    .from("urbanizaciones")
    .select("id")
    .limit(2);
  if (lookupError) return { data: null, error: lookupError };
  if (!rows?.length) return { data: null, error: null, notFound: true };
  if (rows.length > 1) return { data: null, error: null, ambiguous: true };

  const { data, error } = await supabase
    .from("urbanizaciones")
    .update(fields)
    .eq("id", rows[0].id)
    .select("id")
    .maybeSingle();

  return {
    data: data ? { id: data.id, ...fields } : null,
    error,
  };
}
