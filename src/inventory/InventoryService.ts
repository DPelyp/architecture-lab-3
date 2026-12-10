import { StockRepository } from "./StockRepository.ts";
import type { CartLine } from "../shared/calculateTotal.ts";

export class InventoryService {
  private readonly stock: StockRepository;

  constructor(stock = new StockRepository()) {
    this.stock = stock;
  }

  reserve(lines: CartLine[]): void {
    const quantities = new Map<string, number>();

    // Об'єднуємо однакові товари
    for (const line of lines) {
      quantities.set(
        line.productId,
        (quantities.get(line.productId) ?? 0) + line.quantity,
      );
    }

    // Передаємо резервування до Repository
    this.stock.reserveMany(quantities);
  }
}