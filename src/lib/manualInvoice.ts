export interface ManualInvoiceAmountItem {
  quantidade: string;
  valor_unitario: string;
}

export const manualInvoiceItemTotal = (item: ManualInvoiceAmountItem) =>
  (parseFloat(item.quantidade) || 0) * (parseFloat(item.valor_unitario) || 0);

export const calculateManualInvoiceSubtotal = (items: ManualInvoiceAmountItem[]) =>
  items.reduce((sum, item) => sum + manualInvoiceItemTotal(item), 0);

export const calculateManualInvoiceTotal = (subtotal: number, discount: number) =>
  Math.round((subtotal - discount + Number.EPSILON) * 100) / 100;

export const validateManualInvoiceDiscount = (
  subtotal: number,
  discount: number,
  description: string
): string | null => {
  if (discount < 0) return "O desconto não pode ser negativo";
  if (discount > subtotal) return "O desconto não pode ser maior que o subtotal";
  if (discount > 0 && !description.trim()) return "Informe o descritivo do desconto";
  return null;
};
