import { describe, expect, it } from "vitest";
import {
  calculateManualInvoiceTotal,
  validateManualInvoiceDiscount,
} from "./manualInvoice";

describe("desconto da fatura avulsa", () => {
  it("subtrai o desconto em reais do subtotal", () => {
    expect(calculateManualInvoiceTotal(1000, 125.5)).toBe(874.5);
  });

  it("exige o descritivo quando houver desconto", () => {
    expect(validateManualInvoiceDiscount(1000, 100, "  ")).toBe(
      "Informe o descritivo do desconto"
    );
    expect(validateManualInvoiceDiscount(1000, 100, "Cortesia comercial")).toBeNull();
  });

  it("não permite desconto maior que o subtotal", () => {
    expect(validateManualInvoiceDiscount(100, 100.01, "Cortesia")).toBe(
      "O desconto não pode ser maior que o subtotal"
    );
  });

  it("não permite desconto negativo", () => {
    expect(validateManualInvoiceDiscount(100, -1, "Cortesia")).toBe(
      "O desconto não pode ser negativo"
    );
  });
});
