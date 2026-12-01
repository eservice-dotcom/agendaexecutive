import * as XLSX from "xlsx";
import logo from "@/assets/logo-executive-service.png";

export interface GroupedInvoiceVenda {
  id: string;
  numero_venda: number;
  data_venda: string;
  valor_total: number;
}

interface GroupedInvoiceAgendaItem {
  cot?: string | null;
}

export interface GroupedInvoiceVendaItem {
  venda_id: string;
  agenda_items?: GroupedInvoiceAgendaItem | GroupedInvoiceAgendaItem[] | null;
}

export interface GroupedInvoiceLine {
  vendaId: string;
  numeroVenda: number;
  cots: string[];
  valorTotal: number;
}

export interface GroupedInvoiceData {
  numeroFatura: number;
  cliente: string;
  dataVencimento?: string | null;
  observacoes?: string | null;
  valorTotal: number;
  lines: GroupedInvoiceLine[];
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
};

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

/** Builds one invoice line per sale, preserving the sale's saved total. */
export const buildGroupedInvoiceLines = (
  vendas: GroupedInvoiceVenda[],
  vendaItems: GroupedInvoiceVendaItem[],
): GroupedInvoiceLine[] => {
  const cotsByVenda = new Map<string, Set<string>>();

  vendaItems.forEach((item) => {
    const agendaItems = Array.isArray(item.agenda_items)
      ? item.agenda_items
      : item.agenda_items
        ? [item.agenda_items]
        : [];
    const cots = cotsByVenda.get(item.venda_id) || new Set<string>();

    agendaItems.forEach((agendaItem) => {
      const cot = agendaItem.cot?.trim();
      if (cot) cots.add(cot);
    });

    if (cots.size > 0) cotsByVenda.set(item.venda_id, cots);
  });

  return [...vendas]
    .sort((a, b) => {
      const byDate = (a.data_venda || "").localeCompare(b.data_venda || "");
      return byDate || a.numero_venda - b.numero_venda;
    })
    .map((venda) => ({
      vendaId: venda.id,
      numeroVenda: venda.numero_venda,
      cots: [...(cotsByVenda.get(venda.id) || [])],
      valorTotal: Number(venda.valor_total) || 0,
    }));
};

export const groupedInvoiceFileTitle = (numeroFatura: number, lines: GroupedInvoiceLine[]) => {
  const cots = [...new Set(lines.flatMap((line) => line.cots))];
  return `Fatura nº ${numeroFatura} - Executive Service${cots.length ? ` - Nº OS ${cots.join(", ")}` : ""}`;
};

export const generateGroupedInvoice = (data: GroupedInvoiceData) => {
  const logoUrl = new URL(logo, window.location.origin).href;
  const fileTitle = groupedInvoiceFileTitle(data.numeroFatura, data.lines);
  const total = data.lines.reduce((sum, line) => sum + line.valorTotal, 0);

  const rows = data.lines.map((line) => `
    <tr>
      <td class="os">${escapeHtml(line.cots.join(", ") || "—")}</td>
      <td class="value">${formatCurrency(line.valorTotal)}</td>
    </tr>
  `).join("");

  const html = `<!DOCTYPE html><html><head><title>${escapeHtml(fileTitle)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Arial,sans-serif;padding:20px;color:#1a1a1a;font-size:11px}
.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;border-bottom:3px solid #b8860b;padding-bottom:12px}
.header img{height:50px}
.header-info{text-align:right}
.header-info h1{font-size:18px;color:#b8860b;margin-bottom:4px}
.header-info p{font-size:10px;color:#666}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px}
.info-box{background:#f9f9f9;border:1px solid #e0e0e0;border-radius:6px;padding:10px}
.info-box h3{font-size:9px;text-transform:uppercase;color:#888;margin-bottom:4px;letter-spacing:0.5px}
.info-box p{font-size:10px;margin-bottom:2px}
table{width:100%;border-collapse:collapse;margin-top:8px}
th{background:#2d3748;color:#fff;padding:8px 10px;text-align:left;font-size:10px;text-transform:uppercase}
th:last-child,td.value{text-align:right}
td{padding:8px 10px;border-bottom:1px solid #e0e0e0;font-size:11px}
td.os{font-family:monospace;font-weight:bold}
td.value{font-family:monospace;font-weight:bold}
tr.total td{background:#fdf8ef;border-top:2px solid #b8860b;border-bottom:2px solid #b8860b;color:#8a6508;font-size:12px}
.observacoes{margin-top:16px;padding:10px;background:#fffbeb;border:1px solid #f0d68a;border-radius:4px;white-space:pre-wrap}
.footer{margin-top:16px;padding-top:8px;border-top:2px solid #b8860b;text-align:center;font-size:9px;color:#888}
@media print{body{padding:10px}@page{size:portrait;margin:10mm}tr{break-inside:avoid}}
</style></head><body>
<div class="header">
  <img src="${logoUrl}" alt="Executive Service" />
  <div class="header-info">
    <h1>FATURA Nº ${data.numeroFatura}</h1>
    <p>${escapeHtml(data.cliente)}</p>
    <p>Emitido em: ${new Date().toLocaleString("pt-BR")}</p>
  </div>
</div>
<div class="info-grid">
  <div class="info-box"><h3>Cliente</h3><p><strong>${escapeHtml(data.cliente)}</strong></p></div>
  <div class="info-box"><h3>Detalhes</h3>
    <p><strong>Vencimento:</strong> ${formatDate(data.dataVencimento)}</p>
    <p><strong>Valor Total:</strong> ${formatCurrency(data.valorTotal)}</p>
  </div>
</div>
<table>
  <thead><tr><th>O.S.</th><th>Valor Total da Venda</th></tr></thead>
  <tbody>
    ${rows}
    <tr class="total"><td>TOTAL GERAL</td><td class="value">${formatCurrency(total)}</td></tr>
  </tbody>
</table>
${data.observacoes ? `<div class="observacoes"><strong>Observações:</strong> ${escapeHtml(data.observacoes)}</div>` : ""}
<div class="footer"><p>Executive Service — Fatura gerada automaticamente</p></div>
</body></html>`;

  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.onload = () => printWindow.print();
};

export const generateGroupedInvoiceExcel = (data: GroupedInvoiceData) => {
  const rows = data.lines.map((line) => ({
    "O.S.": line.cots.join(", ") || "—",
    "Valor Total da Venda": line.valorTotal,
  }));

  rows.push({
    "O.S.": "TOTAL GERAL",
    "Valor Total da Venda": data.lines.reduce((sum, line) => sum + line.valorTotal, 0),
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = [{ wch: 36 }, { wch: 24 }];

  rows.forEach((_, index) => {
    const cell = worksheet[`B${index + 2}`];
    if (cell) cell.z = 'R$ #,##0.00';
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Fatura");

  const fileName = groupedInvoiceFileTitle(data.numeroFatura, data.lines)
    .replace(/[\\/:*?"<>|]/g, "-");
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
};
