import { jsPDF } from "jspdf";
import { buildPrivateSaleContractClauses } from "@/features/ventas/pdf/privateSaleContract";

const margin = 22;
const fontSize = 10.5;
const lineHeight = 5.2;

export function generatePrivateSaleContractPdf(sale, contract) {
  const pdf = new jsPDF({ unit: "mm", format: "letter" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - margin;
  const model = buildPrivateSaleContractClauses(sale, contract);
  let y = margin;

  pdf.setFont("times", "bold");
  pdf.setFontSize(12);
  const title = "DOCUMENTO PRIVADO DE VENTA DE TERRENO";
  pdf.text(title, pageWidth / 2, y, { align: "center" });
  const titleWidth = pdf.getTextWidth(title);
  pdf.setLineWidth(0.25);
  pdf.line((pageWidth - titleWidth) / 2, y + 1, (pageWidth + titleWidth) / 2, y + 1);
  y += 9;

  for (const clause of model.clauses) {
    if (clause.label) {
      const heading = clause.qualifier
        ? `${clause.label} ${clause.qualifier}`
        : clause.label;
      y = drawParagraph(pdf, heading, y, contentWidth, bottomLimit, {
        bold: true,
        justify: false,
      });
    }
    y = drawParagraph(pdf, clause.text, y, contentWidth, bottomLimit, {
      bold: false,
      justify: true,
    });
    y += 2;
  }

  if (y + 10 > bottomLimit) {
    pdf.addPage();
    y = margin;
  }
  pdf.setFont("times", "normal");
  pdf.setFontSize(fontSize);
  pdf.text(`Trinidad, ${model.date}`, pageWidth - margin, y, { align: "right" });
  y += 12;

  const signatureHeight = 24;
  if (y + signatureHeight > bottomLimit) {
    pdf.addPage();
    y = margin + 10;
  }
  drawSignature(
    pdf,
    margin + contentWidth * 0.25,
    y,
    model.seller,
    model.sellerId,
    model.sellerRole,
  );
  drawSignature(
    pdf,
    margin + contentWidth * 0.75,
    y,
    model.buyer,
    model.buyerId,
    model.buyerRole,
  );

  for (let page = 1; page <= pdf.getNumberOfPages(); page += 1) {
    pdf.setPage(page);
    pdf.setFont("times", "normal");
    pdf.setFontSize(8);
    pdf.text("Cc./Arch. Digital", margin, pageHeight - 9);
  }

  pdf.save(`Documento-Privado-Venta-Lote-${sale.lote.numero}-${sale.id.slice(0, 8)}.pdf`);
}

function drawParagraph(pdf, text, y, width, bottomLimit, { bold, justify }) {
  pdf.setFont("times", bold ? "bold" : "normal");
  pdf.setFontSize(fontSize);
  const paragraphs = String(text).split("\n");
  for (const paragraph of paragraphs) {
    const lines = pdf.splitTextToSize(paragraph, width);
    for (let index = 0; index < lines.length; index += 1) {
      if (y + lineHeight > bottomLimit) {
        pdf.addPage();
        y = margin;
        pdf.setFont("times", bold ? "bold" : "normal");
        pdf.setFontSize(fontSize);
      }
      const isLastLine = index === lines.length - 1;
      pdf.text(lines[index], margin, y, {
        align: justify && !isLastLine ? "justify" : "left",
        maxWidth: width,
      });
      y += lineHeight;
    }
    y += paragraph ? 1 : 0;
  }
  return y;
}

function drawSignature(pdf, centerX, y, name, identification, role) {
  pdf.setFont("times", "normal");
  pdf.setFontSize(fontSize);
  pdf.text("______________________________", centerX, y, { align: "center" });
  pdf.text(name, centerX, y + 5, { align: "center" });
  pdf.text(`C.I. Nº ${identification}`, centerX, y + 10, { align: "center" });
  pdf.text(role, centerX, y + 15, { align: "center" });
}
