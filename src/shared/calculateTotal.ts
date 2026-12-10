export type CartLine = {
  productId: string;
  unitPrice: number;
  quantity: number;
};

export function calculateTotal(
  lines: readonly CartLine[],
  taxRate: number,
  discountPercent: number,
): number {
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  const discounted =
    subtotal * (1 - discountPercent / 100);

  return Number(
    (discounted * (1 + taxRate)).toFixed(2),
  );
}