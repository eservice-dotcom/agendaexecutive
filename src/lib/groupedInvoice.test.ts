import { describe, expect, it } from "vitest";
import { buildGroupedInvoiceLines, groupedInvoiceFileTitle } from "./groupedInvoice";

const vendas = [
  { id: "venda-2", numero_venda: 251, data_venda: "2026-11-02", valor_total: 1240.5 },
  { id: "venda-1", numero_venda: 250, data_venda: "2026-11-01", valor_total: 2833 },
];

describe("buildGroupedInvoiceLines", () => {
  it("usa o valor total salvo de cada venda", () => {
    const lines = buildGroupedInvoiceLines(vendas, [
      { venda_id: "venda-1", agenda_items: { cot: "275468" } },
    ]);

    expect(lines.find((line) => line.vendaId === "venda-1")?.valorTotal).toBe(2833);
    expect(lines.find((line) => line.vendaId === "venda-2")?.valorTotal).toBe(1240.5);
  });

  it("agrupa as O.S. da mesma venda sem repetição e sem misturar vendas", () => {
    const lines = buildGroupedInvoiceLines(vendas, [
      { venda_id: "venda-1", agenda_items: { cot: "275468" } },
      { venda_id: "venda-1", agenda_items: { cot: "275469" } },
      { venda_id: "venda-1", agenda_items: { cot: "275468" } },
      { venda_id: "venda-2", agenda_items: { cot: "299902" } },
    ]);

    expect(lines.find((line) => line.vendaId === "venda-1")?.cots).toEqual(["275468", "275469"]);
    expect(lines.find((line) => line.vendaId === "venda-2")?.cots).toEqual(["299902"]);
  });

  it("mantém a venda mesmo quando ela não tem O.S. e ordena por data e número", () => {
    const lines = buildGroupedInvoiceLines(vendas, []);

    expect(lines.map((line) => line.numeroVenda)).toEqual([250, 251]);
    expect(lines.every((line) => line.cots.length === 0)).toBe(true);
  });
});

describe("groupedInvoiceFileTitle", () => {
  it("inclui no nome todas as O.S. uma única vez", () => {
    const lines = buildGroupedInvoiceLines(vendas, [
      { venda_id: "venda-1", agenda_items: [{ cot: "275468" }, { cot: "275469" }] },
      { venda_id: "venda-2", agenda_items: { cot: "275468" } },
    ]);

    expect(groupedInvoiceFileTitle(310, lines)).toBe(
      "Fatura nº 310 - Executive Service - Nº OS 275468, 275469",
    );
  });
});
