import "server-only";

export async function listSaleDocuments(supabase, saleId) {
  const { data, error } = await supabase.rpc("admin_sale_documents", {
    p_sale_id: saleId,
  });
  return { data, error };
}

export async function saveSaleDocument(supabase, saleId, tipo, storagePath, fileName) {
  const { data, error } = await supabase.rpc("register_sale_document", {
    p_sale_id: saleId,
    p_tipo: tipo,
    p_storage_path: storagePath,
    p_nombre_archivo: fileName,
  });
  return { data, error };
}

export async function reviewSaleDocument(supabase, saleId, documentId, input) {
  const { data, error } = await supabase.rpc("review_sale_document", {
    p_sale_id: saleId,
    p_document_id: documentId,
    p_estado: input.estado,
    p_observaciones: input.observaciones ?? null,
  });
  return { data, error };
}
