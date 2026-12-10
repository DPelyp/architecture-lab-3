import { database } from "../database.ts";

export class StockRepository {
  find(productId: string) {
    return database.stock.get(productId);
  }

  reserveMany(quantities: Map<string, number>): void {
    // Перевіряємо всі позиції до будь-яких змін
    for (const [productId, quantity] of quantities) {
      const row = this.find(productId);

      if (
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        !row ||
        row.available < quantity
      ) {
        throw new Error(`Insufficient stock for ${productId}`);
      }
    }

    // Списуємо після успішної перевірки
    for (const [productId, quantity] of quantities) {
      const row = this.find(productId)!;

      database.stock.set(productId, {
        productId,
        available: row.available - quantity,
      });
    }
  }
}