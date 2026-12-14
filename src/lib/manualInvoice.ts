const toCents = (value: number) => Math.round((value + Number.EPSILON) * 100);

export interface ManualInvoiceAmountItem {
  quantidade: string;
  valor_unitario: string;
}

export const manualInvoiceItemTotal = (item: ManualInvoiceAmountItem) =>
  toCents((parseFloat(item.quantidade) || 0) * (parseFloat(item.valor_unitario) || 0)) / 100;

export const calculateManualInvoiceSubtotal = (items: ManualInvoiceAmountItem[]) =>
  items.reduce((sumCents, item) => sumCents + toCents(manualInvoiceItemTotal(item)), 0) / 100;

export const calculateManualInvoiceTotal = (subtotal: number, discount: number) =>
  (toCents(subtotal) - toCents(discount)) / 100;

export const validateManualInvoiceDiscount = (
  subtotal: number,
  discount: number,
  description: string
): string | null => {
  if (discount < 0) return "O desconto não pode ser negativo";
  const discountCents = toCents(discount);
  const subtotalCents = toCents(subtotal);
  if (discountCents > subtotalCents) return "O desconto não pode ser maior que o subtotal";
  if (discountCents > 0 && !description.trim()) return "Informe o descritivo do desconto";
  return null;
};
