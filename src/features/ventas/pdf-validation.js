export async function isValidPdfFile(file) {
  if (!file || file.size < 10) return false;
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (header !== "%PDF-") return false;
  const tailStart = Math.max(0, file.size - 1024);
  const tail = new TextDecoder().decode(await file.slice(tailStart).arrayBuffer());
  return tail.includes("%%EOF");
}
